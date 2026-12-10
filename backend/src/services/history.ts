import { HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { DAY_MS, dayKey } from '../utils/dates.js';

// Turns a user's saved records into the plain lists the AI service analyses.
// Every record carries its local calendar day so the analysis never has to guess time zones.
export async function buildHistory(userId: string, days = 90, end = new Date()) {
  const user = await User.findById(userId).lean();
  const tz = user?.preferences?.timezone ?? 'Asia/Kolkata';
  const from = new Date(end.getTime() - days * DAY_MS);
  const range = { $gte: from, $lte: end };

  const [meals, symptoms, sleep, mood, stool, water] = await Promise.all([
    Meal.find({ userId, mealTime: range }).sort({ mealTime: 1 }).lean(),
    Symptom.find({ userId, date: range }).sort({ date: 1 }).lean(),
    SleepLog.find({ userId, recordedAt: range }).lean(),
    MoodLog.find({ userId, recordedAt: range }).lean(),
    StoolLog.find({ userId, recordedAt: range }).lean(),
    HydrationLog.find({ userId, recordedAt: range }).lean(),
  ]);

  return {
    user,
    tz,
    from,
    to: end,
    payload: {
      meals: meals.map((m) => ({
        id: String(m._id),
        day: dayKey(m.mealTime, tz),
        time: m.mealTime.toISOString(),
        speed: m.eatingSpeed ?? 'normal',
        portion: m.portionSize ?? 'medium',
        score: m.mealScore ?? null,
        foods: m.foodItems.map((f: any) => ({
          id: f.foodId ?? null,
          name: f.name,
          // Spice level 2 or more counts as "spicy" for the tag-group analysis.
          tags: [...(f.tags ?? []), ...((f.spice ?? 0) >= 2 && !(f.tags ?? []).includes('spicy') ? ['spicy'] : [])],
        })),
      })),
      symptoms: symptoms.map((s) => ({
        day: dayKey(s.date, tz),
        time: s.date.toISOString(),
        type: s.symptomType,
        severity: s.severity,
        mealId: s.associatedMealId ? String(s.associatedMealId) : null,
      })),
      sleep: sleep.map((s) => ({ day: dayKey(s.recordedAt, tz), hours: s.sleepDuration, quality: s.sleepQuality })),
      mood: mood.map((m) => ({ day: dayKey(m.recordedAt, tz), mood: m.mood, stress: m.stressLevel })),
      stool: stool.map((s) => ({ day: dayKey(s.recordedAt, tz), bristolType: s.bristolType })),
      water: water.map((w) => ({ day: dayKey(w.recordedAt, tz), ml: w.quantityMl })),
    },
    counts: { meals: meals.length, symptoms: symptoms.length, sleep: sleep.length, mood: mood.length, stool: stool.length, water: water.length },
  };
}

export function historyDays(payload: { meals: any[]; symptoms: any[]; sleep: any[]; mood: any[]; water: any[]; stool: any[] }) {
  const days = new Set<string>();
  for (const list of Object.values(payload)) for (const r of list) days.add(r.day);
  return days.size;
}

// The simulator and the analysis pages ask for the same history again and again. Keeping it for a
// minute per user saves six queries per request; any new, edited or deleted record clears it.
const HISTORY_TTL_MS = env.NODE_ENV === 'test' ? 0 : 60 * 1000;
const historyCache = new Map<string, { at: number; value: Awaited<ReturnType<typeof buildHistory>> }>();

export async function cachedHistory(userId: string, days = 90) {
  const key = `${userId}:${days}`;
  const hit = historyCache.get(key);
  if (hit && Date.now() - hit.at < HISTORY_TTL_MS) return hit.value;
  const value = await buildHistory(userId, days);
  if (HISTORY_TTL_MS) {
    if (historyCache.size >= 500) historyCache.delete(historyCache.keys().next().value!);
    historyCache.set(key, { at: Date.now(), value });
  }
  return value;
}

export function forgetHistory(userId: string) {
  for (const key of historyCache.keys()) if (key.startsWith(`${userId}:`)) historyCache.delete(key);
}
