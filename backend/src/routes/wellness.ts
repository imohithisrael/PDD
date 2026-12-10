import { Router } from 'express';
import { z } from 'zod';
import { FOODS, fitsDiet, fodmapLight, getFood } from '../data/foods.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Challenge, UserPreference } from '../models/Intelligence.js';
import { CravingLog, HydrationLog, Meal, MoodLog } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { tryAi } from '../services/aiClient.js';
import { bodyStats, suggestedWaterMl } from '../services/body.js';
import { cachedHistory } from '../services/history.js';
import { buildMealPlan } from '../services/planner.js';
import { CHALLENGE_DOSES, challengeVerdict } from '../services/challenge.js';
import { DAY_MS, dayKey, localHour, mean, round } from '../utils/dates.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { parseObjectId } from '../utils/objectId.js';
import { challengeCreate, challengeDayInput } from '../validators/index.js';

// Reference intakes for healthy Indian adults, from ICMR-NIN "Nutrient Requirements for Indians" (2020),
// checked against the NIN brief note (nin.res.in/rdabook/brief_note.pdf). Fibre is not in that note, so the
// fibre target is the WHO 2023 adult guideline of at least 25 g a day.
// Where men and women differ, both are shown because the profile does not ask for sex.
// Check the report itself before relying on any figure.
const REFERENCE = {
  proteinG: { label: 'Protein', unit: 'g', perKg: 0.83, fallback: [46, 54], note: '0.83 g per kg of body weight' },
  ironMg: { label: 'Iron', unit: 'mg', range: [19, 29], note: 'Men 19 mg, women 29 mg' },
  fibreG: { label: 'Fibre', unit: 'g', range: [25, 25], note: 'At least 25 g (WHO carbohydrate guideline, 2023)' },
  calciumMg: { label: 'Calcium', unit: 'mg', range: [1000, 1000], note: 'Adults' },
  vitaminCMg: { label: 'Vitamin C', unit: 'mg', range: [65, 80], note: 'Women 65 mg, men 80 mg' },
} as const;

const FOOD_GROUPS: Record<string, (tags: string[], cat: string) => boolean> = {
  'Cereals and millets': (_t, c) => ['rice', 'wheat', 'millet', 'fermented-batter', 'fermented-rice', 'rice-dish'].includes(c),
  Pulses: (t) => t.includes('legume') || t.includes('rice-lentil'),
  Vegetables: (t) => t.includes('vegetable'),
  Fruit: (t) => t.includes('fruit'),
  'Milk and curd': (t) => t.includes('dairy'),
  'Nuts and seeds': (_t, c) => c === 'nuts',
  'Fermented foods': (t) => t.includes('fermented'),
  'Egg, fish and meat': (_t, c) => ['egg', 'meat', 'fish'].includes(c),
};

async function personalBadges(userId: string) {
  const { payload } = await cachedHistory(userId, 120);
  const res = await tryAi('/analyze/patterns', payload);
  if (!res.ok) return { available: false as const, badges: {} as Record<string, any>, groups: {} as Record<string, any> };
  const badges = Object.fromEntries(res.data.foodAssociations.foods.map((f: any) => [f.key, f]));
  const groups = Object.fromEntries(res.data.foodAssociations.tagGroups.map((g: any) => [g.key, g]));
  return { available: true as const, badges, groups };
}

export function wellnessRoutes() {
  const r = Router();
  r.use(['/nutrients', '/recommendations', '/meal-plan', '/water-schedule', '/challenges', '/cravings-summary', '/body'], requireAuth);

  r.get('/body', asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).lean();
    ok(res, 'Body details loaded', { ...bodyStats(user), suggestedWaterMl: suggestedWaterMl(user) });
  }));

  // Nutrient estimates from logged meals, as a daily average over days that have meals.
  r.get('/nutrients', asyncHandler(async (req, res) => {
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 7));
    const user = await User.findById(req.userId).lean();
    const tz = user?.preferences?.timezone ?? 'Asia/Kolkata';
    const meals = await Meal.find({ userId: req.userId, mealTime: { $gte: new Date(Date.now() - days * DAY_MS) } }).lean();
    const loggedDays = new Set(meals.map((m) => dayKey(m.mealTime, tz))).size;
    const totals: Record<string, number> = { kcal: 0, proteinG: 0, ironMg: 0, fibreG: 0, calciumMg: 0, vitaminCMg: 0 };
    let customItems = 0;
    const groupsSeen = new Set<string>();
    const foods = new Set<string>();
    for (const m of meals)
      for (const f of m.foodItems as any[]) {
        if (!f.foodId) customItems++;
        foods.add((f.foodId || f.name).toLowerCase());
        const food = f.foodId ? getFood(f.foodId) : null;
        for (const [g, test] of Object.entries(FOOD_GROUPS)) if (test(f.tags ?? [], food?.category ?? '')) groupsSeen.add(g);
        for (const k of Object.keys(totals)) totals[k] += f.nutrition?.[k] ?? 0;
      }
    const weight = user?.body?.weightKg;
    const nutrients = Object.entries(REFERENCE).map(([key, ref]) => {
      const perDay = loggedDays ? round(totals[key] / loggedDays) : null;
      const range: number[] = 'perKg' in ref ? (weight ? [round(ref.perKg * weight), round(ref.perKg * weight)] : [...ref.fallback]) : [...ref.range];
      return { key, label: ref.label, unit: ref.unit, averagePerDay: perDay, reference: range, referenceNote: 'perKg' in ref && weight ? `${ref.note} (${weight} kg)` : ref.note, percentOfLower: perDay == null ? null : Math.round((perDay / range[0]) * 100) };
    });
    ok(res, 'Nutrient estimates loaded', {
      days, loggedDays, kcalPerDay: loggedDays ? Math.round(totals.kcal / loggedDays) : null, nutrients,
      diversity: { distinctFoods: foods.size, foodGroups: [...groupsSeen], groupCount: groupsSeen.size, groupTotal: Object.keys(FOOD_GROUPS).length },
      customItemsWithoutData: customItems,
      source: 'Protein, iron, calcium and vitamin C: ICMR-NIN, Nutrient Requirements for Indians (2020). Fibre: WHO carbohydrate guideline (2023). Food values are rounded catalogue estimates.',
      caveat: 'These are estimates of what you ate, not what your body absorbed. Days you did not log are left out of the average.',
    });
  }));

  // Fermented and probiotic food suggestions, filtered by diet type and by the user's own reaction history.
  r.get('/recommendations/probiotic', asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).lean();
    const dietType = user?.dietaryProfile?.dietType;
    const personal = await personalBadges(req.userId!);
    const lactoseGroup = personal.groups['lactose'];
    const lactoseFlag = lactoseGroup && ['moderate', 'strong'].includes(lactoseGroup.patternStrength);

    const candidates = FOODS.filter((f) => f.tags.includes('fermented') && fitsDiet(f, dietType));
    const suggestions: any[] = [];
    const leftOut: any[] = [];
    for (const f of candidates) {
      const b = personal.badges[f.id];
      const why: string[] = [];
      if (f.tags.includes('probiotic')) why.push('Fermented with live cultures when freshly made at home');
      else why.push('Made by fermentation (the cooked dish may not keep live cultures)');
      if (f.fodmap === 0) why.push('Low estimated FODMAP level');
      if (!f.tags.includes('dairy')) why.push('Dairy-free');
      if (b?.badge === 'safe') why.push(`You ate it ${b.exposures} times with few or no symptoms afterwards`);
      if (b?.badge === 'trigger') {
        leftOut.push({ id: f.id, name: f.name, reason: `Followed by symptoms after ${b.reactions} of ${b.exposures} meals in your records` });
        continue;
      }
      if (lactoseFlag && f.tags.includes('lactose')) {
        leftOut.push({ id: f.id, name: f.name, reason: 'Contains lactose, and lactose-containing meals lined up with your symptoms' });
        continue;
      }
      const rank = (b?.badge === 'safe' ? 3 : 0) + (f.fodmap === 0 ? 2 : 0) + (f.tags.includes('probiotic') ? 1 : 0) - (b?.badge === 'watch' ? 2 : 0);
      suggestions.push({ id: f.id, name: f.name, names: f.names, serving: f.serving, fodmapLight: fodmapLight(f.fodmap), personalBadge: b?.badge ?? 'not-enough-data', why, rank });
    }
    suggestions.sort((a, b) => b.rank - a.rank);
    ok(res, 'Suggestions loaded', {
      dietType: dietType ?? 'no-preference',
      personalised: personal.available,
      personalNote: personal.available ? 'Ranked using your own reaction history.' : 'The AI service is unavailable, so these are not personalised right now.',
      suggestions,
      leftOut,
      note: 'These are everyday foods, not supplements or treatment. Start with small amounts if a food is new to you.',
    });
  }));

  r.get('/meal-plan', asyncHandler(async (req, res) => {
    const q = z.object({
      lowFodmap: z.enum(['true', 'false']).default('false'),
      variant: z.coerce.number().int().min(0).max(999).default(0),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      excludeTriggers: z.enum(['true', 'false']).default('true'),
    }).parse(req.query);
    const user = await User.findById(req.userId).lean();
    const tz = user?.preferences?.timezone ?? 'Asia/Kolkata';
    const avoid = new Set<string>();
    let personalised = false;
    if (q.excludeTriggers === 'true') {
      const personal = await personalBadges(req.userId!);
      personalised = personal.available;
      for (const [id, b] of Object.entries(personal.badges)) if ((b as any).badge === 'trigger') avoid.add(id);
    }
    const plan = buildMealPlan({ dietType: user?.dietaryProfile?.dietType, lowFodmap: q.lowFodmap === 'true', avoid, date: q.date ?? dayKey(new Date(), tz), variant: q.variant });
    ok(res, 'Meal plan ready', {
      ...plan, lowFodmap: q.lowFodmap === 'true', dietType: user?.dietaryProfile?.dietType ?? 'no-preference', excludedTriggers: [...avoid], personalised,
      note: q.lowFodmap === 'true'
        ? 'Low-FODMAP mode only uses foods with a green estimated FODMAP level. A strict low-FODMAP diet is meant to be short-term and is best done with a dietitian.'
        : 'Built from the GutGenome food catalogue. Swap anything you do not like; the plan is a starting point.',
    });
  }));

  // Water schedule: spreads the daily goal across waking hours and shows progress for today.
  r.get('/water-schedule', asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).lean();
    const prefs = await UserPreference.findOne({ userId: req.userId }).lean();
    const tz = user?.preferences?.timezone ?? 'Asia/Kolkata';
    const goal = prefs?.dashboardPreferences?.hydrationGoalMl ?? 2500;
    const toHour = (v?: string | null, d = 8) => (v && /^\d{1,2}:\d{2}$/.test(v) ? Number(v.split(':')[0]) : d);
    const wake = Math.max(4, toHour(user?.preferences?.mealSchedule?.breakfast, 8) - 1);
    const sleep = 22;
    const slots = 8;
    const step = (sleep - 1 - wake) / (slots - 1);
    const per = Math.round(goal / slots / 50) * 50;
    const todayKey = dayKey(new Date(), tz);
    const today = await HydrationLog.find({ userId: req.userId, recordedAt: { $gte: new Date(Date.now() - 1.2 * DAY_MS) } }).lean();
    const todays = today.filter((w) => dayKey(w.recordedAt, tz) === todayKey);
    const drunk = todays.reduce((s, w) => s + w.quantityMl, 0);
    const nowHour = localHour(new Date(), tz);
    let remaining = drunk;
    const schedule = Array.from({ length: slots }, (_, i) => {
      const hour = Math.round(wake + i * step);
      const done = remaining >= per;
      remaining = Math.max(0, remaining - per);
      return { time: `${String(hour).padStart(2, '0')}:00`, ml: per, done, due: !done && hour <= nowHour };
    });
    ok(res, 'Water schedule ready', {
      goalMl: goal, suggestedGoalMl: suggestedWaterMl(user), todayMl: drunk, schedule,
      tips: [
        'Drink a glass with each meal and one between meals.',
        'Front-load the day, so you are not drinking a lot right before bed.',
        'Hot weather, exercise and illness raise how much you need.',
      ],
      mealTiming: [
        'Eat at roughly the same times each day. Your meal times are on the Digital Gut Twin page.',
        'Leave two to three hours between dinner and lying down, especially if acidity bothers you.',
      ],
      note: 'The suggested goal is a starting point of about 35 ml per kg of body weight. Set your own in settings.',
    });
  }));

  // Reintroduction challenge: one food, three days, growing servings, symptoms scored each day.
  r.get('/challenges', asyncHandler(async (req, res) => {
    ok(res, 'Challenges loaded', await Challenge.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(30).lean());
  }));

  r.post('/challenges', validateBody(challengeCreate), asyncHandler(async (req, res) => {
    const food = getFood(req.body.foodId);
    if (!food) throw new ApiError(400, 'VALIDATION_ERROR', 'Unknown food');
    if (await Challenge.exists({ userId: req.userId, status: 'active' })) throw new ApiError(409, 'CHALLENGE_ACTIVE', 'Finish or stop your current challenge first. Testing one food at a time keeps results clear');
    const challenge = await Challenge.create({
      userId: req.userId, foodId: food.id, foodName: food.name, startDate: new Date(),
      days: CHALLENGE_DOSES.map((servings, i) => ({ day: i + 1, servings })),
    });
    ok(res, 'Challenge started', challenge, 201);
  }));

  r.get('/challenges/:id', asyncHandler(async (req, res) => {
    const c = await Challenge.findOne({ _id: parseObjectId(req.params.id), userId: req.userId }).lean();
    if (!c) throw new ApiError(404, 'NOT_FOUND', 'Challenge not found');
    ok(res, 'Challenge loaded', c);
  }));

  r.post('/challenges/:id/days', validateBody(challengeDayInput), asyncHandler(async (req, res) => {
    const c = await Challenge.findOne({ _id: parseObjectId(req.params.id), userId: req.userId });
    if (!c) throw new ApiError(404, 'NOT_FOUND', 'Challenge not found');
    if (c.status !== 'active') throw new ApiError(409, 'CHALLENGE_CLOSED', 'This challenge is already finished');
    const days = c.days as any[];
    const next = days.find((d) => d.symptomScore == null);
    if (!next || next.day !== req.body.day) throw new ApiError(400, 'VALIDATION_ERROR', `Log day ${next?.day ?? 3} next`);
    Object.assign(next, { eatenAt: req.body.eatenAt, symptomScore: req.body.symptomScore, notes: req.body.notes });
    const logged = days.filter((d) => d.symptomScore != null);
    const verdict = challengeVerdict(logged);
    if (verdict && (logged.length === 3 || req.body.symptomScore >= 5)) {
      c.status = 'completed';
      c.verdict = verdict.verdict as any;
      c.verdictNote = verdict.note;
      c.completedAt = new Date();
    }
    c.markModified('days');
    await c.save();
    ok(res, c.status === 'completed' ? 'Challenge complete' : `Day ${req.body.day} recorded`, c.toObject());
  }));

  r.post('/challenges/:id/stop', asyncHandler(async (req, res) => {
    const c = await Challenge.findOneAndUpdate({ _id: parseObjectId(req.params.id), userId: req.userId, status: 'active' }, { $set: { status: 'stopped', completedAt: new Date() } }, { returnDocument: 'after' }).lean();
    if (!c) throw new ApiError(404, 'NOT_FOUND', 'No active challenge with that id');
    ok(res, 'Challenge stopped', c);
  }));

  r.delete('/challenges/:id', asyncHandler(async (req, res) => {
    const result = await Challenge.deleteOne({ _id: parseObjectId(req.params.id), userId: req.userId });
    if (!result.deletedCount) throw new ApiError(404, 'NOT_FOUND', 'Challenge not found');
    ok(res, 'Challenge deleted');
  }));

  // Craving patterns: counts only. No claims about gut bacteria.
  r.get('/cravings-summary', asyncHandler(async (req, res) => {
    const days = Math.min(180, Math.max(7, Number(req.query.days) || 30));
    const user = await User.findById(req.userId).lean();
    const tz = user?.preferences?.timezone ?? 'Asia/Kolkata';
    const since = new Date(Date.now() - days * DAY_MS);
    const [cravings, moods] = await Promise.all([
      CravingLog.find({ userId: req.userId, recordedAt: { $gte: since } }).lean(),
      MoodLog.find({ userId: req.userId, recordedAt: { $gte: since } }).lean(),
    ]);
    const count = (key: (c: any) => string | undefined) =>
      cravings.reduce((acc, c) => { const k = key(c); if (k) acc[k] = (acc[k] ?? 0) + 1; return acc; }, {} as Record<string, number>);
    const stressByDay = new Map<string, number[]>();
    moods.forEach((m) => { const k = dayKey(m.recordedAt, tz); stressByDay.set(k, [...(stressByDay.get(k) ?? []), m.stressLevel]); });
    let highStress = 0, otherStress = 0;
    const highDays = [...stressByDay].filter(([, v]) => mean(v)! >= 7).map(([k]) => k);
    const otherDays = [...stressByDay].filter(([, v]) => mean(v)! < 7).map(([k]) => k);
    cravings.forEach((c) => { const k = dayKey(c.recordedAt, tz); if (highDays.includes(k)) highStress++; else if (otherDays.includes(k)) otherStress++; });
    const hours = Array.from({ length: 24 }, () => 0);
    cravings.forEach((c) => hours[localHour(c.recordedAt, tz)]++);
    ok(res, 'Craving summary loaded', {
      days, total: cravings.length,
      byType: count((c) => c.craving), byTrigger: count((c) => c.trigger),
      gaveInRate: cravings.length ? round(cravings.filter((c) => c.gaveIn).length / cravings.length, 2) : null,
      byHour: hours,
      stressComparison: highDays.length >= 3 && otherDays.length >= 3
        ? { available: true, perHighStressDay: round(highStress / highDays.length), perOtherDay: round(otherStress / otherDays.length), highStressDays: highDays.length, otherDays: otherDays.length }
        : { available: false, note: 'Needs at least 3 high-stress days and 3 other days with stress ratings.' },
      note: 'This shows when and why you crave things. It does not say anything about gut bacteria or nutrient deficiencies.',
    });
  }));

  return r;
}
