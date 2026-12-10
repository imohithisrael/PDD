import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { GutScore, Prediction, UserInsight, UserPreference } from '../models/Intelligence.js';
import { CravingLog, HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { tryAi } from '../services/aiClient.js';
import { cachedHistory } from '../services/history.js';
import { DAY_MS, dayKey, localHour, mean, round } from '../utils/dates.js';
import { asyncHandler, ok } from '../utils/http.js';

const rangeDays = (v: unknown, fallback = 7) => Math.min(365, Math.max(1, Number(v) || fallback));

// Every calendar day in the range, so charts show gaps instead of silently joining distant points.
function dayList(from: Date, to: Date, tz: string) {
  const out: string[] = [];
  for (let t = from.getTime(); t <= to.getTime() + 1; t += DAY_MS) out.push(dayKey(new Date(t), tz));
  return [...new Set(out)];
}

async function userContext(userId: string) {
  const [user, prefs] = await Promise.all([User.findById(userId).lean(), UserPreference.findOne({ userId }).lean()]);
  return { user, tz: user?.preferences?.timezone ?? 'Asia/Kolkata', goal: prefs?.dashboardPreferences?.hydrationGoalMl ?? 2500 };
}

export function dashboardRoutes() {
  const r = Router();
  r.use(requireAuth);

  r.get('/overview', asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const days = rangeDays(req.query.days);
    const { tz, goal } = await userContext(userId);
    const now = new Date();
    const from = new Date(now.getTime() - days * DAY_MS);
    const range = { $gte: from, $lte: now };
    const weekRange = { $gte: new Date(now.getTime() - 7 * DAY_MS), $lte: now };

    const [latestScore, meals, symptoms, water, sleeps, weekMeals, predictions, insights] = await Promise.all([
      GutScore.findOne({ userId }).sort({ calculationDate: -1 }).lean(),
      Meal.find({ userId, mealTime: range }).sort({ mealTime: -1 }).lean(),
      Symptom.find({ userId, date: range }).lean(),
      HydrationLog.find({ userId, recordedAt: range }).lean(),
      SleepLog.find({ userId, recordedAt: range }).lean(),
      Meal.find({ userId, mealTime: weekRange }).select('foodItems.plants').lean(),
      Prediction.find({ userId }).sort({ generatedAt: -1 }).limit(3).select('predictionType output.explanation output.reaction.explanation generatedAt method').lean(),
      UserInsight.find({ userId }).sort({ generatedAt: -1 }).limit(3).lean(),
    ]);

    const today = dayKey(now, tz);
    const waterByDay = new Map<string, number>();
    water.forEach((w) => waterByDay.set(dayKey(w.recordedAt, tz), (waterByDay.get(dayKey(w.recordedAt, tz)) ?? 0) + w.quantityMl));

    const symptomCounts: Record<string, number> = {};
    symptoms.forEach((s) => (symptomCounts[s.symptomType] = (symptomCounts[s.symptomType] ?? 0) + 1));

    const recentFoods: string[] = [];
    for (const m of meals) for (const f of m.foodItems as any[]) if (!recentFoods.includes(f.name) && recentFoods.length < 8) recentFoods.push(f.name);

    const plants = new Set<string>();
    weekMeals.forEach((m) => (m.foodItems as any[]).forEach((f) => (f.plants ?? []).forEach((p: string) => plants.add(p))));

    ok(res, 'Overview loaded', {
      rangeDays: days,
      gutScore: latestScore
        ? { score: latestScore.score, category: latestScore.category, factors: latestScore.factorScores, calculatedAt: latestScore.calculationDate, version: latestScore.scoringVersion, dataCoverage: latestScore.dataCoverage, recommendations: latestScore.recommendations ?? [] }
        : null,
      counts: { meals: meals.length, symptoms: symptoms.length, waterEntries: water.length, sleepEntries: sleeps.length },
      hydration: { todayMl: waterByDay.get(today) ?? 0, goalMl: goal, averageMlOnLoggedDays: waterByDay.size ? Math.round(mean([...waterByDay.values()])!) : null },
      sleep: { averageHours: sleeps.length ? round(mean(sleeps.map((s) => s.sleepDuration))!) : null },
      mealScore: { average: meals.some((m) => m.mealScore != null) ? Math.round(mean(meals.filter((m) => m.mealScore != null).map((m) => m.mealScore!))!) : null },
      plantsThisWeek: { count: plants.size, target: 30, plants: [...plants].sort() },
      frequentSymptoms: Object.entries(symptomCounts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([type, count]) => ({ type, count })),
      recentFoods,
      latestPredictions: predictions,
      insights,
    });
  }));

  r.get('/analytics', asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const days = rangeDays(req.query.days, 30);
    const { tz, goal } = await userContext(userId);
    const now = new Date();
    const from = new Date(now.getTime() - (days - 1) * DAY_MS);
    const range = { $gte: new Date(from.getTime() - DAY_MS), $lte: now };

    const [meals, symptoms, water, sleeps, moods, stools, scores] = await Promise.all([
      Meal.find({ userId, mealTime: range }).lean(),
      Symptom.find({ userId, date: range }).lean(),
      HydrationLog.find({ userId, recordedAt: range }).lean(),
      SleepLog.find({ userId, recordedAt: range }).lean(),
      MoodLog.find({ userId, recordedAt: range }).lean(),
      StoolLog.find({ userId, recordedAt: range }).lean(),
      GutScore.find({ userId, calculationDate: range }).sort({ calculationDate: 1 }).lean(),
    ]);

    const days_ = dayList(from, now, tz);
    const daily = new Map(days_.map((d) => [d, { day: d, meals: 0, mealScore: [] as number[], symptoms: 0, severity: 0, waterMl: 0, sleep: [] as number[], stress: [] as number[], mood: [] as number[], gutScore: null as number | null }]));
    const at = (d: Date) => daily.get(dayKey(d, tz));
    meals.forEach((m) => { const x = at(m.mealTime); if (x) { x.meals++; if (m.mealScore != null) x.mealScore.push(m.mealScore); } });
    symptoms.forEach((s) => { const x = at(s.date); if (x) { x.symptoms++; x.severity += s.severity; } });
    water.forEach((w) => { const x = at(w.recordedAt); if (x) x.waterMl += w.quantityMl; });
    sleeps.forEach((s) => at(s.recordedAt)?.sleep.push(s.sleepDuration));
    moods.forEach((m) => { const x = at(m.recordedAt); if (x) { x.stress.push(m.stressLevel); x.mood.push(m.mood); } });
    scores.forEach((g) => { const x = daily.get(g.day); if (x) x.gutScore = g.score ?? null; });

    const series = [...daily.values()].map((d) => ({
      day: d.day, meals: d.meals, symptoms: d.symptoms, severity: d.severity, waterMl: d.waterMl || null,
      sleepHours: d.sleep.length ? round(mean(d.sleep)!) : null, stress: d.stress.length ? round(mean(d.stress)!) : null,
      mood: d.mood.length ? round(mean(d.mood)!) : null, mealScore: d.mealScore.length ? Math.round(mean(d.mealScore)!) : null, gutScore: d.gutScore,
    }));

    const count = <T,>(xs: T[], key: (x: T) => string) => xs.reduce((acc, x) => ((acc[key(x)] = (acc[key(x)] ?? 0) + 1), acc), {} as Record<string, number>);
    ok(res, 'Analytics loaded', {
      rangeDays: days,
      hydrationGoalMl: goal,
      series,
      mealCategories: count(meals, (m) => m.mealCategory),
      symptomTypes: count(symptoms, (s) => s.symptomType),
      bristolTypes: count(stools, (s) => String(s.bristolType)),
    });
  }));

  // One cell per day for the logging calendar: how many records were saved, which kinds, and the day's
  // worst symptom. Only dates and counts are read, so this stays fast for a year of data.
  r.get('/logging-calendar', asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const days = Math.min(366, Math.max(28, Number(req.query.days) || 182));
    const { tz } = await userContext(userId);
    const now = new Date();
    const from = new Date(now.getTime() - (days - 1) * DAY_MS);
    const since = (field: string) => ({ userId, [field]: { $gte: from } });
    const [meals, symptoms, water, sleeps, moods, stools] = await Promise.all([
      Meal.find(since('mealTime')).select('mealTime').lean(),
      Symptom.find(since('date')).select('date severity').lean(),
      HydrationLog.find(since('recordedAt')).select('recordedAt').lean(),
      SleepLog.find(since('recordedAt')).select('recordedAt').lean(),
      MoodLog.find(since('recordedAt')).select('recordedAt').lean(),
      StoolLog.find(since('recordedAt')).select('recordedAt').lean(),
    ]);
    const cells = new Map(dayList(from, now, tz).map((d) => [d, { day: d, records: 0, kinds: [] as string[], maxSeverity: 0 }]));
    const mark = (at: Date, kind: string, severity = 0) => {
      const c = cells.get(dayKey(at, tz));
      if (!c) return;
      c.records += 1;
      if (!c.kinds.includes(kind)) c.kinds.push(kind);
      c.maxSeverity = Math.max(c.maxSeverity, severity);
    };
    meals.forEach((m) => mark(m.mealTime, 'meal'));
    symptoms.forEach((s) => mark(s.date, 'symptom', s.severity));
    water.forEach((w) => mark(w.recordedAt, 'water'));
    sleeps.forEach((s) => mark(s.recordedAt, 'sleep'));
    moods.forEach((m) => mark(m.recordedAt, 'mood'));
    stools.forEach((s) => mark(s.recordedAt, 'stool'));
    const list = [...cells.values()];
    // Streak: consecutive days up to today with at least one record. Today counts once something is logged.
    let streak = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].records > 0) streak++;
      else if (i === list.length - 1) continue;
      else break;
    }
    ok(res, 'Logging calendar loaded', { days: list, activeDays: list.filter((c) => c.records > 0).length, streak });
  }));

  r.get('/recent-activity', asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const limit = 6;
    const [meals, symptoms, water, sleeps, moods, stools, cravings] = await Promise.all([
      Meal.find({ userId }).sort({ mealTime: -1 }).limit(limit).lean(),
      Symptom.find({ userId }).sort({ date: -1 }).limit(limit).lean(),
      HydrationLog.find({ userId }).sort({ recordedAt: -1 }).limit(limit).lean(),
      SleepLog.find({ userId }).sort({ recordedAt: -1 }).limit(limit).lean(),
      MoodLog.find({ userId }).sort({ recordedAt: -1 }).limit(limit).lean(),
      StoolLog.find({ userId }).sort({ recordedAt: -1 }).limit(limit).lean(),
      CravingLog.find({ userId }).sort({ recordedAt: -1 }).limit(limit).lean(),
    ]);
    const items = [
      ...meals.map((m) => ({ kind: 'meal', id: m._id, at: m.mealTime, title: `${m.mealCategory}: ${m.foodItems.map((f: any) => f.name).join(', ')}` })),
      ...symptoms.map((s) => ({ kind: 'symptom', id: s._id, at: s.date, title: `${s.symptomType}, severity ${s.severity}/10` })),
      ...water.map((w) => ({ kind: 'water', id: w._id, at: w.recordedAt, title: `${w.quantityMl} ml of water` })),
      ...sleeps.map((s) => ({ kind: 'sleep', id: s._id, at: s.recordedAt, title: `${s.sleepDuration} h sleep, quality ${s.sleepQuality}/5` })),
      ...moods.map((m) => ({ kind: 'mood', id: m._id, at: m.recordedAt, title: `Mood ${m.mood}/5, stress ${m.stressLevel}/10` })),
      ...stools.map((s) => ({ kind: 'stool', id: s._id, at: s.recordedAt, title: `Bristol type ${s.bristolType}` })),
      ...cravings.map((c) => ({ kind: 'craving', id: c._id, at: c.recordedAt, title: `${c.craving} craving, ${c.intensity}/5` })),
    ]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 15);
    ok(res, 'Recent activity loaded', items);
  }));

  // Digital Gut Twin: a computed profile of the user's recorded habits. Each section states how it was made.
  r.get('/digital-gut-twin', asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const days = 60;
    const { tz } = await userContext(userId);
    const now = new Date();
    const from = new Date(now.getTime() - days * DAY_MS);
    const range = { $gte: from, $lte: now };
    const [meals, symptoms, sleeps, moods, stools, scores, water] = await Promise.all([
      Meal.find({ userId, mealTime: range }).lean(),
      Symptom.find({ userId, date: range }).lean(),
      SleepLog.find({ userId, recordedAt: range }).lean(),
      MoodLog.find({ userId, recordedAt: range }).sort({ recordedAt: 1 }).lean(),
      StoolLog.find({ userId, recordedAt: range }).lean(),
      GutScore.find({ userId }).sort({ calculationDate: -1 }).limit(60).lean(),
      HydrationLog.find({ userId, recordedAt: range }).lean(),
    ]);

    // Frequently eaten foods
    const foodCount: Record<string, number> = {};
    meals.forEach((m) => (m.foodItems as any[]).forEach((f) => (foodCount[f.name] = (foodCount[f.name] ?? 0) + 1)));
    const frequentFoods = Object.entries(foodCount).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count }));

    // Symptom frequency
    const symCount: Record<string, { count: number; severity: number }> = {};
    symptoms.forEach((s) => {
      const x = (symCount[s.symptomType] ??= { count: 0, severity: 0 });
      x.count++;
      x.severity += s.severity;
    });
    const symptomPattern = Object.entries(symCount).sort((a, b) => b[1].count - a[1].count).map(([type, v]) => ({ type, count: v.count, averageSeverity: round(v.severity / v.count) }));

    // Meal timing: average hour for each meal type and the share of late dinners
    const hours: Record<string, number[]> = {};
    meals.forEach((m) => (hours[m.mealCategory] ??= []).push(localHour(m.mealTime, tz)));
    const mealTiming = Object.entries(hours).map(([category, hs]) => ({ category, averageHour: round(mean(hs)!), meals: hs.length }));
    const dinners = hours.dinner ?? [];
    const lateDinnerShare = dinners.length ? round(dinners.filter((h) => h >= 21).length / dinners.length, 2) : null;

    // Sleep and stress, split into the last 14 days and the 14 before that
    const split = <T,>(xs: T[], at: (x: T) => Date) => {
      const cut = now.getTime() - 14 * DAY_MS;
      const prevCut = cut - 14 * DAY_MS;
      return { recent: xs.filter((x) => at(x).getTime() >= cut), previous: xs.filter((x) => at(x).getTime() >= prevCut && at(x).getTime() < cut) };
    };
    const sl = split(sleeps, (s) => s.recordedAt);
    const st = split(moods, (m) => m.recordedAt);
    const sy = split(symptoms, (s) => s.date);
    const avg = (xs: number[]) => (xs.length ? round(mean(xs)!) : null);
    const recentChanges = [
      { metric: 'Average sleep (h)', recent: avg(sl.recent.map((s) => s.sleepDuration)), previous: avg(sl.previous.map((s) => s.sleepDuration)) },
      { metric: 'Average stress (1-10)', recent: avg(st.recent.map((m) => m.stressLevel)), previous: avg(st.previous.map((m) => m.stressLevel)) },
      { metric: 'Symptom records', recent: sy.recent.length, previous: sy.previous.length },
    ];

    // Stool history
    const bristol: Record<string, number> = {};
    const colours: Record<string, number> = {};
    stools.forEach((s) => {
      bristol[s.bristolType] = (bristol[s.bristolType] ?? 0) + 1;
      if (s.colour) colours[s.colour] = (colours[s.colour] ?? 0) + 1;
    });
    const typical = stools.length ? stools.filter((s) => s.bristolType >= 3 && s.bristolType <= 5).length / stools.length : null;

    // Data completeness: share of the last 30 days with each kind of record
    const last30 = now.getTime() - 30 * DAY_MS;
    const daysWith = (xs: { at: Date }[]) => new Set(xs.filter((x) => x.at.getTime() >= last30).map((x) => dayKey(x.at, tz))).size;
    const completeness = {
      meals: daysWith(meals.map((m) => ({ at: m.mealTime }))) / 30,
      symptoms: daysWith(symptoms.map((s) => ({ at: s.date }))) / 30,
      sleep: daysWith(sleeps.map((s) => ({ at: s.recordedAt }))) / 30,
      mood: daysWith(moods.map((m) => ({ at: m.recordedAt }))) / 30,
      water: daysWith(water.map((w) => ({ at: w.recordedAt }))) / 30,
      stool: daysWith(stools.map((s) => ({ at: s.recordedAt }))) / 30,
    };
    const overall = round(Object.values(completeness).reduce((a, b) => a + b, 0) / 6, 2);

    // Trigger foods and repeated reactions need the AI service. Everything above works without it.
    const { payload } = await cachedHistory(userId, days);
    const assoc = await tryAi('/analyze/patterns', payload);
    const foodResponse = assoc.ok
      ? { available: true, foods: assoc.data.foodAssociations.foods.filter((f: any) => f.exposures >= 2).slice(0, 10), dataSufficiency: assoc.data.foodAssociations.dataSufficiency }
      : { available: false, reason: assoc.error };

    // Plain-language observations. Each one names the numbers it came from.
    const observations: { text: string; source: string }[] = [];
    if (lateDinnerShare != null && lateDinnerShare >= 0.4 && dinners.length >= 5)
      observations.push({ text: `${Math.round(lateDinnerShare * 100)}% of your dinners were at 9 pm or later.`, source: `${dinners.length} dinners in the last ${days} days` });
    const sleepAvg = avg(sleeps.map((s) => s.sleepDuration));
    if (sleepAvg != null && sleeps.length >= 5)
      observations.push({ text: `You slept ${sleepAvg} hours on average${sleepAvg < 7 ? ', below the 7 to 9 hour range' : ''}.`, source: `${sleeps.length} sleep records` });
    if (symptomPattern[0] && symptomPattern[0].count >= 3)
      observations.push({ text: `${symptomPattern[0].type} is your most recorded symptom (${symptomPattern[0].count} times, average severity ${symptomPattern[0].averageSeverity}).`, source: `${symptoms.length} symptom records` });
    if (typical != null && stools.length >= 5)
      observations.push({ text: `${Math.round(typical * 100)}% of stool records were Bristol types 3 to 5.`, source: `${stools.length} stool records` });
    if (foodResponse.available) {
      const t = (foodResponse as any).foods.find((f: any) => f.badge === 'trigger');
      if (t) observations.push({ text: `${t.label} was followed by symptoms after ${t.reactions} of ${t.exposures} meals.`, source: 'Food association analysis, 6 hour window' });
    }
    const change = recentChanges[1];
    if (change.recent != null && change.previous != null && Math.abs(change.recent - change.previous) >= 1.5)
      observations.push({ text: `Your stress ratings ${change.recent > change.previous ? 'rose' : 'fell'} from ${change.previous} to ${change.recent} over the last two weeks.`, source: 'Mood records, two 14-day windows' });

    const insights = await UserInsight.find({ userId }).sort({ generatedAt: -1 }).limit(5).lean();

    ok(res, 'Digital Gut Twin loaded', {
      generatedAt: now,
      periodDays: days,
      dataCompleteness: { overall, byType: Object.fromEntries(Object.entries(completeness).map(([k, v]) => [k, round(v, 2)])) },
      frequentFoods,
      foodResponse,
      symptomPattern,
      mealTiming: { byCategory: mealTiming, lateDinnerShare },
      sleep: { averageHours: sleepAvg, records: sleeps.length },
      stress: { average: avg(moods.map((m) => m.stressLevel)), trend: moods.slice(-30).map((m) => ({ day: dayKey(m.recordedAt, tz), stress: m.stressLevel })) },
      stool: { bristol, colours, typicalShare: typical == null ? null : round(typical, 2), records: stools.length },
      gutScoreHistory: scores.reverse().map((g) => ({ day: g.day, score: g.score })),
      recentChanges,
      observations,
      savedInsights: insights,
      howItWorks: 'Built from your own records over the last 60 days and updated whenever you add a record. It is a summary of your habits and reactions, not a model of your gut bacteria.',
    });
  }));

  return r;
}
