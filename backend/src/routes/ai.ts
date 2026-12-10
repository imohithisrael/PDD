import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Prediction, UserInsight } from '../models/Intelligence.js';
import { Meal, Symptom } from '../models/Tracking.js';
import { callAi, tryAi } from '../services/aiClient.js';
import { cachedHistory, historyDays } from '../services/history.js';
import { acidityRules, contextFeatures, foodFeatures, pickFoods } from '../services/mealFeatures.js';
import { SCORING_VERSION, WEIGHTS } from '../services/gutScore.js';
import { MEAL_SCORE_VERSION } from '../services/mealScore.js';
import { DAY_MS, localHour } from '../utils/dates.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { parseObjectId } from '../utils/objectId.js';
import { foodReactionInput } from '../validators/index.js';

export const DISCLAIMER =
  'GutGenome is an educational and experimental digestive wellness tracking platform. Its calculations, recommendations and predictions are not clinically validated and must not be used to diagnose, treat or prevent medical conditions. Consult a qualified healthcare professional for medical advice.';

const SEVERE_NOTE = 'You recorded a severe symptom recently. If symptoms are strong, keep coming back, or come with blood, fever, weight loss or vomiting, please see a doctor.';

async function severeRecently(userId: string) {
  return Boolean(await Symptom.exists({ userId, severity: { $gte: 8 }, date: { $gte: new Date(Date.now() - 3 * DAY_MS) } }));
}

type Method = 'combined' | 'ml-model' | 'rule-based' | 'statistical';

async function save(userId: string, predictionType: string, inputSnapshot: unknown, output: any, method: Method, modelVersion: string, contributingFactors: unknown[] = []) {
  return Prediction.create({ userId, predictionType, inputSnapshot, output, method, modelVersion, contributingFactors, generatedAt: new Date() });
}

export function aiRoutes() {
  const r = Router();
  r.use(requireAuth);

  // Food reaction simulator: one meal in, four separate results out (food reaction model, bloating model,
  // digestion model, acidity rules), each with its own explanation.
  r.post('/food-reaction', validateBody(foodReactionInput), asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const picked = await pickFoods(userId, req.body.foods);
    const food = foodFeatures(picked);
    const ctx = await contextFeatures(userId, picked.map((p) => p.food.id), { mealHour: req.body.mealHour, eatingSpeed: req.body.eatingSpeed });
    const { payload } = await cachedHistory(userId, 60);
    const context = { historyDays: historyDays(payload), mealCount: payload.meals.length };
    const features = { ...food, ...ctx.features };

    const [reaction, bloating, digestion] = await Promise.all([
      callAi('/predict/food-reaction', { features, context }),
      callAi('/predict/bloating', { features, context }),
      callAi('/predict/digestion', { features, context }),
    ]);
    const acidityDays = new Set(payload.symptoms.filter((s) => s.type === 'acidity' && Date.parse(s.time) > Date.now() - 14 * DAY_MS).map((s) => s.day)).size;
    const acidity = acidityRules(picked, food, req.body.mealHour, acidityDays);

    const output = {
      meal: picked.map((p) => ({ foodId: p.food.id, name: p.food.name, servings: p.servings, fodmap: p.food.fodmap, tags: p.food.tags })),
      features,
      assumptions: ctx.assumptions,
      personal: ctx.personal,
      reaction,
      bloating,
      digestion,
      acidity: { ...acidity, method: 'rule-based', note: 'Acidity is scored with rules only. No model was trained for it.' },
      dataSufficiency: reaction.dataSufficiency,
      severeSymptomNote: (await severeRecently(userId)) ? SEVERE_NOTE : null,
      disclaimer: DISCLAIMER,
    };
    let saved = null;
    if (req.body.save) {
      saved = await save(
        userId, 'food-reaction', { foods: req.body.foods, mealHour: req.body.mealHour, eatingSpeed: req.body.eatingSpeed, features }, output, 'combined',
        `${reaction.mlModel?.modelVersion ?? 'rules-only'}; ${bloating.mlModel?.modelVersion ?? 'rules-only'}; ${digestion.mlModel?.modelVersion ?? 'rules-only'}; ${acidity.version}`,
        reaction.ruleBased.factors,
      );
    }
    ok(res, 'Food reaction analysis complete', { ...output, predictionId: saved?._id ?? null }, 201);
  }));

  // Digestion analysis for one saved meal (the most recent by default).
  r.post('/digestion-analysis', validateBody(z.object({ mealId: z.string().optional() })), asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const meal = req.body.mealId
      ? await Meal.findOne({ _id: parseObjectId(req.body.mealId, 'meal id'), userId }).lean()
      : await Meal.findOne({ userId }).sort({ mealTime: -1 }).lean();
    if (!meal) throw new ApiError(404, 'NOT_FOUND', 'Record a meal first, then run the analysis on it');
    const catalogued = meal.foodItems.filter((f: any) => f.foodId);
    if (!catalogued.length) throw new ApiError(400, 'VALIDATION_ERROR', 'This meal only has custom foods, so there is no food data to analyse');
    const picked = await pickFoods(userId, catalogued.map((f: any) => ({ foodId: f.foodId, servings: f.servings ?? f.quantity })));
    const tz = 'Asia/Kolkata';
    const ctx = await contextFeatures(userId, picked.map((p) => p.food.id), {
      mealHour: localHour(meal.mealTime, tz), eatingSpeed: (meal.eatingSpeed as any) ?? 'normal',
    }, meal.mealTime);
    const { payload } = await cachedHistory(userId, 60);
    const features = { ...foodFeatures(picked), ...ctx.features };
    const result = await callAi('/predict/digestion', { features, context: { historyDays: historyDays(payload), mealCount: payload.meals.length } });
    const output = { mealId: String(meal._id), mealTime: meal.mealTime, foods: meal.foodItems.map((f: any) => f.name), ...result, assumptions: ctx.assumptions };
    const saved = await save(userId, 'digestion-analysis', { mealId: String(meal._id), features }, output, 'combined', result.mlModel?.modelVersion ?? 'rules-only', result.ruleBased.factors);
    ok(res, 'Digestion analysis complete', { ...output, predictionId: saved._id }, 201);
  }));

  // History-based analyses run by the AI service. These are statistics and rules, not trained models.
  async function runHistoryAnalysis(userId: string, type: string, path: string, extra: Record<string, unknown> = {}, days = 90) {
    const { payload, from, to } = await cachedHistory(userId, days);
    const result = await callAi(path, { ...payload, ...extra });
    const output = { ...result, observationPeriod: { from, to }, severeSymptomNote: (await severeRecently(userId)) ? SEVERE_NOTE : null };
    const saved = await save(
      userId, type, { days, ...extra, counts: { meals: payload.meals.length, symptoms: payload.symptoms.length } }, output,
      type === 'ibs-risk' ? 'rule-based' : 'statistical', result.rulesVersion ?? 'stats-1.0',
    );
    return { output, saved, payload };
  }

  r.post('/bloating-analysis', validateBody(z.object({ windowHours: z.number().min(1).max(24).optional() })), asyncHandler(async (req, res) => {
    const { output, saved } = await runHistoryAnalysis(req.userId!, 'bloating-analysis', '/analyze/bloating-triggers', req.body.windowHours ? { windowHours: req.body.windowHours } : {});
    ok(res, 'Bloating analysis complete', { ...output, predictionId: saved._id }, 201);
  }));

  r.post('/ibs-risk-explorer', asyncHandler(async (req, res) => {
    const { output, saved } = await runHistoryAnalysis(req.userId!, 'ibs-risk', '/analyze/ibs-risk');
    ok(res, 'IBS pattern indicator calculated', { ...output, predictionId: saved._id }, 201);
  }));

  // Food associations and gut-brain correlations. The strongest findings are also saved as insights.
  r.post('/personalised-insights', validateBody(z.object({ windowHours: z.number().min(1).max(24).optional() })), asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const { output, saved } = await runHistoryAnalysis(userId, 'personalised-insights', '/analyze/patterns', req.body.windowHours ? { windowHours: req.body.windowHours } : {});
    const now = new Date();
    const period = { from: output.observationPeriod.from, to: output.observationPeriod.to };
    const insights: any[] = [];
    for (const f of (output.foodAssociations?.foods ?? []).filter((x: any) => x.badge === 'trigger').slice(0, 3)) {
      insights.push({
        userId, insightType: 'food-association', generatedAt: now, observationPeriod: period, evidence: f,
        description: `${f.label} was followed by a digestive symptom after ${f.reactions} of ${f.exposures} meals (${Math.round(f.reactionRate * 100)}%), compared with ${Math.round((f.baselineRate ?? 0) * 100)}% for your other meals.`,
      });
    }
    for (const c of (output.correlations ?? []).filter((x: any) => x.available && Math.abs(x.r) >= 0.3 && !(x.ci95[0] < 0 && x.ci95[1] > 0)).slice(0, 3)) {
      insights.push({ userId, insightType: 'gut-brain-correlation', generatedAt: now, observationPeriod: period, evidence: c, description: c.interpretation });
    }
    if (insights.length) await UserInsight.insertMany(insights);
    ok(res, 'Personal patterns analysed', { ...output, savedInsights: insights.length, predictionId: saved._id }, 201);
  }));

  r.get('/best-worst-days', asyncHandler(async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 60, 14), 180);
    const { payload } = await cachedHistory(req.userId!, days);
    ok(res, 'Best and worst days compared', await callAi('/analyze/best-worst-days', payload));
  }));

  // Personal food badges (safe, watch, trigger) for every food the user has eaten.
  r.get('/food-badges', asyncHandler(async (req, res) => {
    const { payload } = await cachedHistory(req.userId!, 120);
    const result = await callAi('/analyze/patterns', payload);
    const assoc = result.foodAssociations;
    const badges = Object.fromEntries(
      assoc.foods.map((f: any) => [f.key, { badge: f.badge, exposures: f.exposures, reactions: f.reactions, reactionRate: f.reactionRate, label: f.label }]),
    );
    ok(res, 'Food badges loaded', { badges, dataSufficiency: assoc.dataSufficiency, method: assoc.method, windowHours: assoc.reactionWindowHours });
  }));

  r.get('/insights', asyncHandler(async (req, res) => {
    const items = await UserInsight.find({ userId: req.userId }).sort({ generatedAt: -1 }).limit(20).lean();
    ok(res, 'Insights loaded', items);
  }));

  r.get('/predictions/history', asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const filter: Record<string, unknown> = { userId: req.userId };
    if (typeof req.query.type === 'string' && req.query.type) filter.predictionType = req.query.type;
    const [items, total] = await Promise.all([
      Prediction.find(filter).sort({ generatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Prediction.countDocuments(filter),
    ]);
    ok(res, 'Prediction history loaded', items, 200, { pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
  }));

  r.get('/predictions/:id', asyncHandler(async (req, res) => {
    const item = await Prediction.findOne({ _id: parseObjectId(req.params.id), userId: req.userId }).lean();
    if (!item) throw new ApiError(404, 'NOT_FOUND', 'Prediction not found');
    ok(res, 'Prediction loaded', item);
  }));

  r.delete('/predictions/:id', asyncHandler(async (req, res) => {
    const result = await Prediction.deleteOne({ _id: parseObjectId(req.params.id), userId: req.userId });
    if (!result.deletedCount) throw new ApiError(404, 'NOT_FOUND', 'Prediction not found');
    ok(res, 'Prediction deleted');
  }));

  // Model card: everything a viewer needs to judge how far to trust each result.
  r.get('/model-card', asyncHandler(async (_req, res) => {
    const models = await tryAi('/models', undefined, 'GET');
    ok(res, 'Model card loaded', {
      aiServiceAvailable: models.ok,
      models: models.ok ? models.data : null,
      gutScore: {
        version: SCORING_VERSION, weights: WEIGHTS, windowDays: 7,
        summary: 'Weighted average of seven factors from the last 7 days. Missing factors are left out and the other weights are rescaled. Needs at least three factors covering half the weight.',
      },
      mealScore: { version: MEAL_SCORE_VERSION, parts: { quality: 40, plantVariety: 20, fibre: 20, protein: 10, portion: 10 } },
      ruleLayers: ['rules-1.0 (digestion, food reaction, bloating)', 'acidity-rules-1.0', 'ibs-indicator-1.0'],
      statistics: 'Food associations, correlations with 95% confidence intervals, best vs worst days. Pandas and NumPy on your own records.',
      disclaimer: DISCLAIMER,
    });
  }));

  return r;
}
