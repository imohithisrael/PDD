import { forgetHistory } from './history.js';
import { env } from '../config/env.js';
import { GutScore, UserPreference } from '../models/Intelligence.js';
import { HydrationLog, Meal, MoodLog, SleepLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { DAY_MS, clamp01, dayKey, mean, round } from '../utils/dates.js';
import { mealQuality } from './mealScore.js';

// Gut health score: an experimental wellness indicator built from the user's own records.
// It is NOT a clinical score. The formula is documented in docs/ai-model-documentation.md.
// Changing weights or factor formulas means bumping SCORING_VERSION. Old scores keep the version
// they were calculated with, so history is never silently rewritten.
// v1.1 uses meal score 1.1 for the meal quality factor. Weights are unchanged from v1.0.
export const SCORING_VERSION = 'v1.1';
export const WINDOW_DAYS = 7;

export const WEIGHTS = {
  sleep: 15,
  hydration: 15,
  mealQuality: 20,
  diversity: 10,
  symptoms: 25,
  stress: 10,
  history: 5,
} as const;
export type FactorKey = keyof typeof WEIGHTS;

export interface ScoreInputs {
  windowDays: number;
  activityDays: number; // days with any record at all
  sleepAvgHours: number | null;
  sleepAvgQuality: number | null;
  hydrationAvgMl: number | null;
  hydrationGoalMl: number;
  mealQualityAvg: number | null; // 0..1
  distinctFoods: number;
  mealCount: number;
  symptomSeveritySum: number;
  stressAvg: number | null;
  priorActivityDays: number;
  priorSymptomSeveritySum: number;
  priorDays: number;
}

export interface FactorResult {
  key: FactorKey;
  label: string;
  weight: number;
  value: number | null; // 0..1, null when the user has no data for it
  points: number | null; // contribution out of `weight`
  detail: string;
}

function sleepScore(hours: number, quality: number | null) {
  // 7 to 9 hours counts as full marks. It drops off linearly outside that range.
  const duration = hours >= 7 && hours <= 9 ? 1 : hours < 7 ? clamp01((hours - 4) / 3) : clamp01(1 - (hours - 9) / 3);
  return quality == null ? duration : 0.7 * duration + 0.3 * ((quality - 1) / 4);
}

export function scoreFromInputs(i: ScoreInputs) {
  const burden = i.symptomSeveritySum / (i.windowDays * 20); // 20 severity points a day = full burden
  const priorBurden = i.priorDays ? i.priorSymptomSeveritySum / (i.priorDays * 20) : 0;
  const hasActivity = i.activityDays >= 3; // otherwise "no symptoms" might just mean "not logging"

  const raw: Record<FactorKey, { label: string; value: number | null; detail: string }> = {
    sleep: {
      label: 'Sleep',
      value: i.sleepAvgHours == null ? null : sleepScore(i.sleepAvgHours, i.sleepAvgQuality),
      detail: i.sleepAvgHours == null ? 'No sleep records in this period' : `Average ${round(i.sleepAvgHours)} h, quality ${i.sleepAvgQuality == null ? 'n/a' : round(i.sleepAvgQuality)}/5`,
    },
    hydration: {
      label: 'Hydration',
      value: i.hydrationAvgMl == null ? null : clamp01(i.hydrationAvgMl / i.hydrationGoalMl),
      detail: i.hydrationAvgMl == null ? 'No hydration records in this period' : `Average ${Math.round(i.hydrationAvgMl)} ml on logged days, goal ${i.hydrationGoalMl} ml`,
    },
    mealQuality: {
      label: 'Meal quality',
      value: i.mealQualityAvg,
      detail: i.mealQualityAvg == null ? 'No meals recorded in this period' : `${i.mealCount} meals, average quality ${round(i.mealQualityAvg * 100, 0)}%`,
    },
    diversity: {
      label: 'Dietary diversity',
      value: i.mealCount ? clamp01(i.distinctFoods / 12) : null,
      detail: i.mealCount ? `${i.distinctFoods} different foods (12 or more scores full marks)` : 'No meals recorded in this period',
    },
    symptoms: {
      label: 'Symptom load',
      value: hasActivity ? clamp01(1 - burden) : null,
      detail: hasActivity ? `Total severity ${i.symptomSeveritySum} across ${i.windowDays} days` : 'Needs at least 3 days with records before symptoms can be scored',
    },
    stress: {
      label: 'Stress',
      value: i.stressAvg == null ? null : clamp01(1 - (i.stressAvg - 1) / 9),
      detail: i.stressAvg == null ? 'No stress ratings in this period' : `Average stress ${round(i.stressAvg)}/10`,
    },
    history: {
      label: 'Recent history',
      value: i.priorActivityDays >= 3 ? clamp01(1 - priorBurden) : null,
      detail: i.priorActivityDays >= 3 ? `Symptom load over the ${i.priorDays} days before this window` : 'Needs earlier records to compare with',
    },
  };

  const factors: FactorResult[] = (Object.keys(WEIGHTS) as FactorKey[]).map((key) => ({
    key,
    label: raw[key].label,
    weight: WEIGHTS[key],
    value: raw[key].value == null ? null : round(raw[key].value!, 3),
    points: raw[key].value == null ? null : round(raw[key].value! * WEIGHTS[key], 1),
    detail: raw[key].detail,
  }));

  const available = factors.filter((f) => f.value != null);
  const weightAvailable = available.reduce((s, f) => s + f.weight, 0);
  const coverage = weightAvailable / 100;
  const enough = available.length >= 3 && coverage >= 0.5;
  // Missing factors are left out and the remaining weights are rescaled, so missing data is neither rewarded nor punished.
  const score = enough ? Math.round((available.reduce((s, f) => s + f.value! * f.weight, 0) / weightAvailable) * 100) : null;

  return { score, category: categorise(score), factors, dataCoverage: round(coverage, 2), recommendations: recommend(factors, enough) };
}

export function categorise(score: number | null) {
  if (score == null) return 'Not enough data';
  if (score >= 80) return 'Consistent habits';
  if (score >= 60) return 'Mostly consistent';
  if (score >= 40) return 'Mixed';
  return 'Irregular';
}

const ADVICE: Record<FactorKey, string> = {
  sleep: 'Sleep is below the 7 to 9 hour range. A steadier bedtime may help your other records line up.',
  hydration: 'Water intake is under your own goal. Try logging a glass with each meal.',
  mealQuality: 'Few meals include vegetables, fibre-rich grains, legumes or fermented foods. Adding one to a meal is a small first step.',
  diversity: 'You ate a narrow set of foods this week. Rotating millets, pulses and vegetables widens it.',
  symptoms: 'Symptom load was high this week. If symptoms are strong or lasting, speak to a doctor.',
  stress: 'Stress ratings were high. Check the gut-brain page to see whether stress and symptoms move together in your records.',
  history: 'Symptoms were frequent before this week as well. A longer pattern is worth sharing with a healthcare professional.',
};

function recommend(factors: FactorResult[], enough: boolean) {
  if (!enough) return ['Record meals, sleep, water, stress and symptoms for a few days to unlock the score.'];
  return factors
    .filter((f) => f.value != null && f.value < 0.6)
    .sort((a, b) => b.weight * (1 - b.value!) - a.weight * (1 - a.value!))
    .slice(0, 3)
    .map((f) => ADVICE[f.key]);
}

// ---------- database side ----------
// Records are fetched once for a whole period and the score inputs are then worked out in memory, so
// one fetch serves the current score, last week's score and any number of history snapshots.
interface ScoreRecords { meals: any[]; sleeps: any[]; moods: any[]; water: any[]; symptoms: any[] }
const PRIOR_DAYS = 21;

async function fetchRecords(userId: string, from: Date, to: Date): Promise<ScoreRecords> {
  const range = { $gte: from, $lte: to };
  const [meals, sleeps, moods, water, symptoms] = await Promise.all([
    Meal.find({ userId, mealTime: range }).select('mealTime foodItems').lean(),
    SleepLog.find({ userId, recordedAt: range }).select('recordedAt sleepDuration sleepQuality').lean(),
    MoodLog.find({ userId, recordedAt: range }).select('recordedAt stressLevel').lean(),
    HydrationLog.find({ userId, recordedAt: range }).select('recordedAt quantityMl').lean(),
    Symptom.find({ userId, date: range }).select('date severity').lean(),
  ]);
  return { meals, sleeps, moods, water, symptoms };
}

async function userContext(userId: string) {
  const [user, prefs] = await Promise.all([User.findById(userId).lean(), UserPreference.findOne({ userId }).lean()]);
  return { tz: user?.preferences?.timezone ?? 'Asia/Kolkata', goal: prefs?.dashboardPreferences?.hydrationGoalMl ?? 2500 };
}

// Pure: the score inputs for the window ending at `end`, from records that cover at least
// [end - windowDays - 21 days, end].
export function inputsFromRecords(r: ScoreRecords, end: Date, tz: string, goal: number, windowDays = WINDOW_DAYS): ScoreInputs {
  const e = end.getTime();
  const s = e - windowDays * DAY_MS;
  const p = s - PRIOR_DAYS * DAY_MS;
  const inWin = (d: Date) => d.getTime() >= s && d.getTime() <= e;
  const inPrior = (d: Date) => d.getTime() >= p && d.getTime() < s;

  const meals = r.meals.filter((m) => inWin(m.mealTime));
  const sleeps = r.sleeps.filter((x) => inWin(x.recordedAt));
  const moods = r.moods.filter((x) => inWin(x.recordedAt));
  const water = r.water.filter((x) => inWin(x.recordedAt));
  const symptoms = r.symptoms.filter((x) => inWin(x.date));
  const priorSymptoms = r.symptoms.filter((x) => inPrior(x.date));

  const days = new Set<string>();
  meals.forEach((m) => days.add(dayKey(m.mealTime, tz)));
  sleeps.forEach((x) => days.add(dayKey(x.recordedAt, tz)));
  moods.forEach((x) => days.add(dayKey(x.recordedAt, tz)));
  water.forEach((x) => days.add(dayKey(x.recordedAt, tz)));
  symptoms.forEach((x) => days.add(dayKey(x.date, tz)));

  const priorDaySet = new Set<string>();
  r.meals.forEach((m) => inPrior(m.mealTime) && priorDaySet.add(dayKey(m.mealTime, tz)));
  r.sleeps.forEach((x) => inPrior(x.recordedAt) && priorDaySet.add(dayKey(x.recordedAt, tz)));
  priorSymptoms.forEach((x) => priorDaySet.add(dayKey(x.date, tz)));

  const waterByDay = new Map<string, number>();
  water.forEach((w) => {
    const k = dayKey(w.recordedAt, tz);
    waterByDay.set(k, (waterByDay.get(k) ?? 0) + w.quantityMl);
  });

  const foodNames = new Set<string>();
  meals.forEach((m) => m.foodItems.forEach((f: any) => foodNames.add((f.foodId || f.name).toLowerCase())));

  return {
    windowDays,
    activityDays: days.size,
    sleepAvgHours: mean(sleeps.map((x) => x.sleepDuration)),
    sleepAvgQuality: mean(sleeps.map((x) => x.sleepQuality)),
    hydrationAvgMl: waterByDay.size ? mean([...waterByDay.values()]) : null,
    hydrationGoalMl: goal,
    mealQualityAvg: meals.length ? mean(meals.map((m) => mealQuality(m.foodItems as any))) : null,
    distinctFoods: foodNames.size,
    mealCount: meals.length,
    symptomSeveritySum: symptoms.reduce((sum, x) => sum + x.severity, 0),
    stressAvg: mean(moods.map((m) => m.stressLevel)),
    priorActivityDays: priorDaySet.size,
    priorSymptomSeveritySum: priorSymptoms.reduce((sum, x) => sum + x.severity, 0),
    priorDays: PRIOR_DAYS,
  };
}

export async function gatherInputs(userId: string, end: Date, windowDays = WINDOW_DAYS): Promise<ScoreInputs> {
  const { tz, goal } = await userContext(userId);
  const records = await fetchRecords(userId, new Date(end.getTime() - (windowDays + PRIOR_DAYS) * DAY_MS), end);
  return inputsFromRecords(records, end, tz, goal, windowDays);
}

function snapshotUpdate(result: ReturnType<typeof scoreFromInputs>, inputs: ScoreInputs, end: Date) {
  return {
    score: result.score, category: result.category, factorScores: result.factors, inputs,
    windowDays: WINDOW_DAYS, dataCoverage: result.dataCoverage, recommendations: result.recommendations, calculationDate: end,
  };
}

export async function calculateGutScore(userId: string, end = new Date(), save = true) {
  const { tz, goal } = await userContext(userId);
  // One fetch covers this week, last week and the 21 days before each.
  const records = await fetchRecords(userId, new Date(end.getTime() - (2 * WINDOW_DAYS + PRIOR_DAYS) * DAY_MS), end);
  const inputs = inputsFromRecords(records, end, tz, goal);
  const result = scoreFromInputs(inputs);
  const previous = scoreFromInputs(inputsFromRecords(records, new Date(end.getTime() - WINDOW_DAYS * DAY_MS), tz, goal));
  const day = dayKey(end, tz);

  let saved = null;
  if (save) {
    // One snapshot per local day. Recalculating on the same day replaces that day's snapshot.
    saved = await GutScore.findOneAndUpdate(
      { userId, day, scoringVersion: SCORING_VERSION },
      { $set: snapshotUpdate(result, inputs, end) },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean();
  }
  return {
    ...result,
    scoringVersion: SCORING_VERSION,
    windowDays: WINDOW_DAYS,
    calculationDate: end,
    previous: { score: previous.score, category: previous.category },
    change: result.score != null && previous.score != null ? result.score - previous.score : null,
    saved,
  };
}

// Many snapshots at once (used to build the demo accounts' history): one fetch and one bulk write.
export async function snapshotGutScores(userId: string, ends: Date[]) {
  if (!ends.length) return 0;
  const { tz, goal } = await userContext(userId);
  const first = Math.min(...ends.map((d) => d.getTime()));
  const last = Math.max(...ends.map((d) => d.getTime()));
  const records = await fetchRecords(userId, new Date(first - (WINDOW_DAYS + PRIOR_DAYS) * DAY_MS), new Date(last));
  const ops = ends.map((end) => {
    const inputs = inputsFromRecords(records, end, tz, goal);
    return {
      updateOne: {
        filter: { userId, day: dayKey(end, tz), scoringVersion: SCORING_VERSION },
        update: { $set: snapshotUpdate(scoreFromInputs(inputs), inputs, end) },
        upsert: true,
      },
    };
  });
  await GutScore.bulkWrite(ops as any, { ordered: false });
  return ops.length;
}

// Called after the user adds or edits records. Failures here must never break the save itself.
export async function refreshGutScoreSafely(userId: string) {
  try {
    await calculateGutScore(userId);
  } catch (err) {
    console.error('Gut score refresh failed:', (err as Error).message);
  }
}

// Writes answer straight away and the gut score is recalculated just after, once per burst of edits
// (logging a meal and two symptoms in a row costs one recalculation, not three). Tests run it inline
// so their results stay deterministic.
const pending = new Map<string, NodeJS.Timeout>();
export const GUT_SCORE_DELAY_MS = 400;

export async function scheduleGutScoreRefresh(userId: string) {
  forgetHistory(userId);
  if (env.NODE_ENV === 'test') return refreshGutScoreSafely(userId);
  clearTimeout(pending.get(userId));
  const timer = setTimeout(() => {
    pending.delete(userId);
    void refreshGutScoreSafely(userId);
  }, GUT_SCORE_DELAY_MS);
  timer.unref();
  pending.set(userId, timer);
}
