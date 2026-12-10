import type { Food } from '../data/foods.js';
import { catalogueFinder, lookupFoods } from './customFoods.js';
import { Meal, MoodLog, SleepLog, Symptom } from '../models/Tracking.js';
import { DAY_MS } from '../utils/dates.js';

export interface PickedFood {
  food: Food;
  servings: number;
}

export async function pickFoods(userId: string, items: { foodId: string; servings: number }[]): Promise<PickedFood[]> {
  const find = await lookupFoods(userId, items.map((it) => it.foodId));
  return items.map((it) => ({ food: find(it.foodId), servings: it.servings }));
}
export const pickCatalogueFoods = (items: { foodId: string; servings: number }[]): PickedFood[] =>
  items.map((it) => ({ food: catalogueFinder(it.foodId), servings: it.servings }));

// Meal-level food features. A meal is as "high FODMAP" as its strongest item, softened by how much of it
// there is: 60% of the highest level plus 40% of the serving-weighted average.
export function foodFeatures(picked: PickedFood[]) {
  const total = picked.reduce((s, p) => s + p.servings, 0);
  const blend = (key: 'fodmap' | 'fat') => {
    const max = Math.max(...picked.filter((p) => p.servings >= 0.5).map((p) => p.food[key]), 0);
    const avg = picked.reduce((s, p) => s + p.food[key] * p.servings, 0) / total;
    return Math.round((0.6 * max + 0.4 * avg) * 100) / 100;
  };
  const has = (tag: string) => (picked.some((p) => p.food.tags.includes(tag)) ? 1 : 0);
  return {
    fodmap: blend('fodmap'),
    fat: blend('fat'),
    spice: Math.max(...picked.map((p) => p.food.spice)),
    lactose: has('lactose'),
    gluten: has('gluten'),
    fermented: has('fermented'),
    fibre_g: Math.min(80, Math.round(picked.reduce((s, p) => s + p.food.nutrition.fibreG * p.servings, 0) * 10) / 10),
    // Portion from total servings: up to 1.5 is small, up to 3 is medium, more is large.
    portion: total <= 1.5 ? 1 : total <= 3 ? 2 : 3,
  };
}

const SPEED = { slow: 1, normal: 2, fast: 3 } as const;

// Personal context from the user's own records. Where a record is missing, a neutral default is used and
// listed in `assumptions` so the page can say exactly what was assumed.
export async function contextFeatures(userId: string, foodIds: string[], opts: { mealHour: number; eatingSpeed: keyof typeof SPEED }, now = new Date()) {
  const assumptions: string[] = [];
  const [sleep, mood, recentSymptoms, pastMeals, symptoms14] = await Promise.all([
    SleepLog.findOne({ userId, recordedAt: { $gte: new Date(now.getTime() - 36 * 3600 * 1000), $lte: now } }).sort({ recordedAt: -1 }).lean(),
    MoodLog.findOne({ userId, recordedAt: { $gte: new Date(now.getTime() - DAY_MS), $lte: now } }).sort({ recordedAt: -1 }).lean(),
    Symptom.find({ userId, date: { $gte: new Date(now.getTime() - 7 * DAY_MS), $lte: now } }).lean(),
    Meal.find({ userId, 'foodItems.foodId': { $in: foodIds }, mealTime: { $lte: now } }).select('mealTime').sort({ mealTime: -1 }).limit(200).lean(),
    Symptom.find({ userId, date: { $gte: new Date(now.getTime() - 14 * DAY_MS), $lte: now } }).select('date symptomType').lean(),
  ]);

  const sleepHours = sleep?.sleepDuration ?? 7;
  if (!sleep) assumptions.push('No sleep record in the last 36 hours, so 7 hours was assumed.');
  const stress = mood?.stressLevel ?? 5;
  if (!mood) assumptions.push('No stress rating in the last day, so a middle value of 5 was assumed.');

  const prevSymptomScore = recentSymptoms.length ? recentSymptoms.reduce((s, x) => s + x.severity, 0) / recentSymptoms.length : 0;

  // Past exposures to any of these foods, and how many were followed by a digestive symptom within 6 hours.
  let reactions = 0;
  if (pastMeals.length) {
    const symTimes = (await Symptom.find({ userId, date: { $gte: pastMeals[pastMeals.length - 1].mealTime } }).select('date').lean()).map((s) => s.date.getTime());
    for (const m of pastMeals) {
      const t = m.mealTime.getTime();
      if (symTimes.some((s) => s >= t && s - t <= 6 * 3600 * 1000)) reactions++;
    }
  } else {
    assumptions.push('You have not logged these foods before, so there is no personal reaction history for them.');
  }

  const bloatDays = new Set(symptoms14.filter((s) => s.symptomType === 'bloating').map((s) => s.date.toISOString().slice(0, 10)));

  return {
    features: {
      meal_hour: opts.mealHour,
      sleep_hours: Math.min(24, sleepHours),
      stress,
      prev_symptom_score: Math.round(prevSymptomScore * 10) / 10,
      prev_reaction_rate: pastMeals.length ? Math.round((reactions / pastMeals.length) * 1000) / 1000 : 0,
      exposures: Math.min(500, pastMeals.length),
      eating_speed: SPEED[opts.eatingSpeed],
      bloating_history_rate: Math.round((bloatDays.size / 14) * 1000) / 1000,
    },
    assumptions,
    personal: { pastExposures: pastMeals.length, pastReactions: reactions },
  };
}

// Acidity-related indicator. Rule-based only: no model is trained for it. Points come from spice, fat,
// caffeine, fried food, fizzy drinks, alcohol, a large portion, a late meal, and the user's own recent
// acidity records. Version 1.1 added the fizzy drink and alcohol rules.
export const ACIDITY_RULES_VERSION = 'acidity-rules-1.1';
export function acidityRules(picked: PickedFood[], f: ReturnType<typeof foodFeatures>, mealHour: number, recentAcidityDays: number) {
  const factors: { label: string; points: number; note: string }[] = [];
  const add = (label: string, points: number, note: string) => points > 0 && factors.push({ label, points, note });
  add('Spicy food', f.spice >= 2 ? 2 : f.spice >= 1 ? 1 : 0, `Spice level ${f.spice} of 3`);
  add('Fatty food', f.fat >= 1.5 ? 2 : f.fat >= 0.75 ? 1 : 0, `Fat level ${f.fat} of 2`);
  add('Caffeine', picked.some((p) => p.food.tags.includes('caffeine')) ? 1 : 0, 'Tea and coffee are commonly reported acidity triggers');
  add('Fried food', picked.some((p) => p.food.tags.includes('fried')) ? 1 : 0, 'Deep-fried items');
  add('Fizzy drink', picked.some((p) => p.food.tags.includes('carbonated')) ? 1 : 0, 'Carbonated drinks can cause reflux and burping');
  add('Alcohol', picked.some((p) => p.food.tags.includes('alcohol')) ? 2 : 0, 'Alcohol relaxes the valve at the top of the stomach');
  add('Large portion', f.portion >= 3 ? 1 : 0, 'Large meals');
  add('Late meal', mealHour >= 21 || mealHour < 4 ? 1 : 0, 'Lying down soon after eating can make acidity worse');
  add('Recent acidity', recentAcidityDays >= 3 ? 2 : recentAcidityDays >= 1 ? 1 : 0, `${recentAcidityDays} day(s) with acidity in the last 14 days`);
  const score = factors.reduce((s, x) => s + x.points, 0);
  return { version: ACIDITY_RULES_VERSION, level: score >= 6 ? 'elevated' : score >= 3 ? 'moderate' : 'low', score, maxScore: 13, factors };
}
