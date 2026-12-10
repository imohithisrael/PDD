// Demo accounts, all filled with SYNTHETIC records (never a real person's data).
//
// Two kinds:
//   shared   One login for the presenter (DEMO_EMAIL / DEMO_PASSWORD). It cannot be deleted, cannot ask
//            for a password reset, and is rebuilt every DEMO_RESET_HOURS when nobody is using it, so
//            its dates always end today.
//   sandbox  A private copy made for each visitor by the "Try the demo" button. No password, signs in
//            straight away, and is deleted with all its records after DEMO_SANDBOX_HOURS.
//
// The 90 days of records have patterns built in on purpose, so the analysis pages have something to find:
//   - meals with curd, milk or paneer are usually followed by bloating within a few hours
//   - high-stress days (two a week) carry more gas and discomfort, shorter sleep and looser stools
//   - late spicy dinners are often followed by acidity
//   - idli, pongal, appam, puttu, pesarattu and ragi dosa are well tolerated
//   - a weekly office canteen thali (a saved food) is followed by bloating every time
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { resolveCatalogueItems, resolveFoodItems, sumNutrition } from '../routes/tracking.js';
import { CustomFood } from '../models/CustomFood.js';
import { Challenge, UserPreference } from '../models/Intelligence.js';
import { RefreshToken } from '../models/AuthTokens.js';
import { CravingLog, HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/http.js';
import { securityEvent } from '../utils/securityLog.js';
import { deleteAccountCompletely, deleteUserRecords } from './accountData.js';
import { hashPassword } from './auth.js';
import { calculateGutScore, snapshotGutScores } from './gutScore.js';
import { scoreMeal } from './mealScore.js';
import { revokeAllSessions } from './sessionGuard.js';

export const DEMO_DAYS = 90;
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const IST = 5.5 * HOUR;

// Small seeded random generator so every reset produces the same demo data.
function rng(seed = 2026) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const BREAKFASTS = [
  ['idli', 'sambar', 'coconut-chutney'], ['plain-dosa', 'sambar'], ['ragi-dosa', 'coconut-chutney'], ['pongal', 'sambar'], ['poha', 'filter-coffee'],
  ['upma', 'filter-coffee'], ['idli', 'coconut-chutney'], ['pesarattu', 'coconut-chutney'], ['appam', 'kadala-curry'], ['puttu', 'banana'],
  ['oats-porridge', 'banana'], ['millet-upma', 'masala-chai'],
];
const LUNCHES = [
  ['rice', 'sambar', 'cabbage-poriyal'], ['curd-rice', 'mango-pickle'], ['rice', 'rasam', 'bhindi-fry'], ['chapati', 'toor-dal', 'mixed-veg-curry'],
  ['veg-biryani', 'raita'], ['rice', 'moong-dal', 'lauki-curry'], ['millet-upma', 'green-salad'], ['lemon-rice', 'carrot-poriyal'],
  ['sambar-rice', 'papad'], ['chapati', 'rajma'], ['bisi-bele-bath', 'buttermilk'], ['jowar-roti', 'palak-paneer'],
];
const DINNERS = [
  ['chapati', 'palak-paneer'], ['chapati', 'chana-masala'], ['idli', 'sambar'], ['parotta', 'mixed-veg-curry'], ['jowar-roti', 'moong-dal'],
  ['rice', 'moong-dal', 'beans-poriyal'], ['paneer-butter-masala', 'butter-naan'], ['ragi-mudde', 'sambar'], ['plain-dosa', 'tomato-chutney'], ['veg-pulao', 'raita'],
  ['khichdi', 'curd'], ['chapati', 'aloo-gobi'],
];
const SNACKS = [
  ['masala-chai'], ['banana'], ['sundal'], ['filter-coffee'], ['guava'], ['buttermilk'], ['samosa', 'masala-chai'], ['milk'], ['peanuts'],
  ['papaya'], ['murukku', 'masala-chai'], ['roasted-chana'], ['apple'], ['lemon-water'], ['makhana'],
];
// Weekend treats, which also give the pattern pages some fried and street food to look at.
const WEEKEND = [['pav-bhaji'], ['chole-bhature'], ['masala-dosa', 'filter-coffee'], ['chicken-biryani', 'raita'], ['pani-puri'], ['vada-pav', 'masala-chai'], ['gulab-jamun']];

// Midnight in India for "d days before now", with hours added on top.
function clock(now: Date) {
  const dayStart = (d: number) => {
    const t = new Date(now.getTime() - d * DAY + IST);
    return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - IST);
  };
  return { dayStart, at: (d: number, hour: number) => new Date(dayStart(d).getTime() + hour * HOUR) };
}

// Builds every synthetic record in memory. No database access, so it can be checked offline.
export function buildDemoRecords(userId: any, now = new Date(), days = DEMO_DAYS) {
  const rand = rng();
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const { at, dayStart } = clock(now);
  const nowHourIst = (now.getTime() - dayStart(0).getTime()) / HOUR;

  const meals: any[] = [];
  const symptoms: any[] = [];
  const docs = { sleep: [] as any[], mood: [] as any[], water: [] as any[], stool: [] as any[], cravings: [] as any[] };

  for (let d = days - 1; d >= 0; d--) {
    const weekday = new Date(dayStart(d).getTime() + IST).getUTCDay(); // 0 Sunday
    const weekend = weekday === 0 || weekday === 6;
    const hardDay = weekday === 2 || weekday === 3; // two stressful weekdays
    const stress = Math.min(10, Math.max(1, Math.round(3 + rand() * 4 + (hardDay ? 3 : 0) - (weekend ? 1 : 0))));
    const sleepH = Math.round(Math.min(9, Math.max(4.5, 7.4 - (stress - 4) * 0.35 + (rand() - 0.5) * 1.4 + (weekend ? 0.5 : 0))) * 2) / 2;
    const isToday = d === 0;
    const plan: [string, string[], number][] = [
      ['breakfast', pick(BREAKFASTS), 8 + rand() * 1.2],
      ['lunch', weekend && rand() < 0.5 ? pick(WEEKEND) : pick(LUNCHES), 13 + rand()],
      ['snack', pick(SNACKS), 16.5 + rand()],
      ['dinner', weekend && rand() < 0.35 ? pick(WEEKEND) : pick(DINNERS), 20 + rand() * 2.2],
    ];
    for (const [cat, foods, hour] of plan) {
      if (isToday && hour > nowHourIst - 0.25) continue; // today is not over yet
      if (rand() < 0.06) continue; // a few forgotten logs, like real life
      const items = resolveCatalogueItems(foods.map((foodId) => ({ foodId, quantity: 1, unit: 'serving' })));
      const totals = sumNutrition(items);
      const portion = rand() < 0.15 ? 'large' : rand() < 0.1 ? 'small' : 'medium';
      const speed = rand() < 0.25 ? 'fast' : rand() < 0.15 ? 'slow' : 'normal';
      const time = at(d, hour);
      meals.push({ userId, mealCategory: cat, mealTime: time, portionSize: portion, eatingSpeed: speed, foodItems: items, nutritionalEstimates: totals, mealScore: scoreMeal(items, totals, portion).score });

      const tags = new Set(items.flatMap((i: any) => i.tags));
      const spicy = Math.max(...items.map((i: any) => i.spice ?? 0)) >= 2;
      const fried = tags.has('fried');
      if (tags.has('lactose') && rand() < 0.7) symptoms.push({ userId, symptomType: 'bloating', severity: Math.min(10, Math.round(3 + rand() * 2 + (portion === 'large' ? 1 : 0) + Math.max(0, stress - 5) * 0.6)), date: new Date(time.getTime() + (1.5 + rand() * 2) * HOUR), durationMinutes: 60 + Math.round(rand() * 90) });
      if (cat === 'dinner' && hour >= 21 && spicy && rand() < 0.7) symptoms.push({ userId, symptomType: 'acidity', severity: Math.round(4 + rand() * 3), date: new Date(time.getTime() + (1 + rand()) * HOUR), durationMinutes: 45 });
      if (fried && rand() < 0.35) symptoms.push({ userId, symptomType: 'acidity', severity: Math.round(3 + rand() * 3), date: new Date(time.getTime() + (1.2 + rand()) * HOUR), durationMinutes: 40 });
      if (speed === 'fast' && rand() < 0.3) symptoms.push({ userId, symptomType: 'gas', severity: Math.round(2 + rand() * 3), date: new Date(time.getTime() + 2.5 * HOUR) });
    }
    // Stress adds its own symptoms in the late evening, more often the higher it is.
    if (stress >= 6 && rand() < 0.5 + (stress - 6) * 0.15) symptoms.push({ userId, symptomType: pick(['gas', 'abdominal-discomfort']), severity: Math.min(10, Math.round(3 + (stress - 5) * 1.3 + rand())), date: at(d, 23 + rand() * 0.5) });

    docs.sleep.push({ userId, sleepDuration: sleepH, sleepQuality: Math.max(1, Math.min(5, Math.round(sleepH - 3 + (rand() - 0.5)))), bedtime: at(d, -sleepH + 7), wakeTime: at(d, 7), recordedAt: at(d, 7) });
    if (!isToday || nowHourIst > 10) if (rand() < 0.92) docs.mood.push({ userId, mood: Math.max(1, Math.min(5, Math.round(5 - stress / 2.5 + rand()))), stressLevel: stress, recordedAt: at(d, isToday ? 10 : 21.5) });
    // Water is logged as a few larger drinks a day, which keeps each demo account small.
    const litres = isToday ? Math.min(1.5, 0.5 * Math.floor(nowHourIst / 4)) : 1.8 + rand() * 1.0 - (hardDay ? 0.4 : 0);
    const drinks = Math.max(0, Math.round(litres / 0.5));
    for (let g = 0; g < drinks; g++) docs.water.push({ userId, quantity: 500, unit: 'ml', quantityMl: 500, recordedAt: at(d, 8 + g * 3) });
    const bristol = stress >= 8 ? pick([5, 6, 6]) : sleepH < 6 ? pick([2, 3, 4]) : pick([3, 4, 4, 4, 5]);
    if (!isToday || nowHourIst > 7.5) docs.stool.push({ userId, bristolType: bristol, frequency: 1, colour: pick(['brown', 'brown', 'brown', 'light-brown', 'dark-brown']), recordedAt: at(d, 7.5) });
    if (!isToday && rand() < (stress >= 7 ? 0.8 : 0.3)) docs.cravings.push({ userId, craving: pick(stress >= 7 ? ['sweet', 'fried', 'caffeine'] : ['sweet', 'salty', 'spicy']), intensity: Math.round(2 + rand() * 3), trigger: stress >= 7 ? 'stress' : pick(['hunger', 'boredom', 'habit']), gaveIn: rand() < 0.5, recordedAt: at(d, 16 + rand() * 3) });
  }

  return { meals, symptoms: symptoms.filter((s) => s.date <= now), docs };
}

// Two family recipes saved as "My foods", so that page and the food search have something to show.
const DEMO_CUSTOM_FOODS = [
  { name: 'Homemade ragi kanji', category: 'millet', diet: 'vegan', serving: '1 glass (250 ml)', servingG: 250, nutrition: { kcal: 150, proteinG: 3, ironMg: 1.5, fibreG: 3, calciumMg: 120, vitaminCMg: 0 }, fodmap: 0, fat: 0, spice: 0, tags: ['millet', 'high-fibre'], plants: ['ragi'], notes: 'Made with buttermilk-free water base' },
  { name: 'Office canteen veg thali', category: 'rice-dish', diet: 'vegetarian', serving: '1 thali', servingG: 550, nutrition: { kcal: 720, proteinG: 20, ironMg: 4, fibreG: 9, calciumMg: 160, vitaminCMg: 20 }, fodmap: 2, fat: 2, spice: 2, tags: ['lactose', 'spicy', 'legume'], plants: ['rice', 'dal', 'cabbage', 'potato'], notes: 'Rice, dal, sabzi, curd, papad' },
];

// Writes the full demo record set for one user. The user's own records are wiped first.
export async function populateDemo(userId: mongoose.Types.ObjectId, now = new Date()) {
  await deleteUserRecords(userId);
  await User.updateOne({ _id: userId }, {
    $set: {
      age: 21, body: { heightCm: 168, weightKg: 62, activityLevel: 'light' },
      dietaryProfile: { dietType: 'vegetarian', restrictions: [], goals: ['Less bloating', 'More regular meals'] },
      preferences: { foodPreferences: ['South Indian'], mealSchedule: { breakfast: '08:00', lunch: '13:00', dinner: '20:30' }, timezone: 'Asia/Kolkata', language: 'en' },
      settings: { onboardingComplete: true },
      demoSeededAt: now,
    },
  });
  await UserPreference.create({ userId, dashboardPreferences: { hydrationGoalMl: 2500, defaultRangeDays: 14 } });

  const { at } = clock(now);
  const { meals, symptoms, docs } = buildDemoRecords(userId, now);

  // Saved foods, then a weekly canteen thali and a few glasses of kanji that use them.
  const custom = await CustomFood.insertMany(DEMO_CUSTOM_FOODS.map((f) => ({ ...f, userId })));
  const [kanji, thali] = custom.map((c) => `my-${c._id}`);
  for (let d = DEMO_DAYS - 3; d > 0; d -= 7) {
    const items = await resolveFoodItems([{ foodId: thali, quantity: 1, unit: 'serving' }], String(userId));
    const totals = sumNutrition(items);
    meals.push({ userId, mealCategory: 'lunch', mealTime: at(d, 13.4), portionSize: 'large', eatingSpeed: 'fast', foodItems: items, nutritionalEstimates: totals, mealScore: scoreMeal(items, totals, 'large').score });
    symptoms.push({ userId, symptomType: 'bloating', severity: 5, date: at(d, 15.6), durationMinutes: 90 });
  }
  for (let d = DEMO_DAYS - 5; d > 0; d -= 9) {
    const items = await resolveFoodItems([{ foodId: kanji, quantity: 1, unit: 'serving' }], String(userId));
    meals.push({ userId, mealCategory: 'beverage', mealTime: at(d, 11), portionSize: 'medium', eatingSpeed: 'normal', foodItems: items, nutritionalEstimates: sumNutrition(items), mealScore: scoreMeal(items, sumNutrition(items), 'medium').score });
  }

  await Meal.insertMany(meals);
  const mealDocs = (await Meal.find({ userId }).select('mealTime').lean()).sort((a, b) => a.mealTime.getTime() - b.mealTime.getTime());
  // Link each symptom to the latest meal before it, within 6 hours.
  for (const s of symptoms) {
    let best: any = null;
    for (const m of mealDocs) {
      if (m.mealTime > s.date) break;
      if (s.date.getTime() - m.mealTime.getTime() <= 6 * HOUR) best = m;
    }
    if (best) s.associatedMealId = best._id;
  }
  await Promise.all([
    Symptom.insertMany(symptoms),
    SleepLog.insertMany(docs.sleep), MoodLog.insertMany(docs.mood), HydrationLog.insertMany(docs.water), StoolLog.insertMany(docs.stool), CravingLog.insertMany(docs.cravings),
  ]);

  // One finished reintroduction challenge, one that ended badly, and one running now.
  await Challenge.insertMany([
    {
      userId, foodId: 'chapati', foodName: 'Chapati', status: 'completed', startDate: at(40, 13), completedAt: at(38, 21),
      days: [{ day: 1, servings: 0.5, eatenAt: at(40, 13), symptomScore: 0 }, { day: 2, servings: 1, eatenAt: at(39, 13), symptomScore: 1 }, { day: 3, servings: 1.5, eatenAt: at(38, 13), symptomScore: 2 }],
      verdict: 'tolerated', verdictNote: 'No notable symptoms across three days, even at a full serving and a half.',
    },
    {
      userId, foodId: 'milk', foodName: 'Milk (full fat, plain)', status: 'completed', startDate: at(20, 11), completedAt: at(19, 18),
      days: [{ day: 1, servings: 0.5, eatenAt: at(20, 11), symptomScore: 3 }, { day: 2, servings: 1, eatenAt: at(19, 11), symptomScore: 6 }, { day: 3, servings: 1.5 }],
      verdict: 'not-tolerated', verdictNote: 'Symptoms reached 6 out of 10 at one serving, so the challenge stopped early.',
    },
    {
      userId, foodId: 'rajma', foodName: 'Rajma (kidney bean curry)', status: 'active', startDate: at(1, 13),
      days: [{ day: 1, servings: 0.5, eatenAt: at(1, 13), symptomScore: 1 }, { day: 2, servings: 1 }, { day: 3, servings: 1.5 }],
    },
  ]);

  // Gut score history: daily for the last 30 days, weekly before that.
  const points: Date[] = [];
  for (let d = DEMO_DAYS - 8; d > 30; d -= 7) points.push(at(d, 23.5));
  for (let d = 30; d >= 1; d--) points.push(at(d, 23.5));
  points.push(now);
  await snapshotGutScores(String(userId), points.slice(0, -1));
  await calculateGutScore(String(userId), now);

  return { meals: meals.length, symptoms: symptoms.length };
}

// ---------------------------------------------------------------- shared presenter account

export async function seedSharedDemo(password: string, now = new Date()) {
  const email = env.DEMO_EMAIL;
  const existing = await User.findOne({ email });
  if (existing && !existing.isDemo) throw new Error(`${email} belongs to a real account. Set DEMO_EMAIL to another address.`);
  let user = existing;
  if (user) {
    user.passwordHash = await hashPassword(password);
    user.demoKind = 'shared';
    user.isDemo = true;
    await user.save();
  } else {
    user = await User.create({ name: 'Demo User (synthetic)', email, passwordHash: await hashPassword(password), isDemo: true, demoKind: 'shared' });
  }
  const counts = await populateDemo(user._id, now);
  return { userId: String(user._id), email, ...counts };
}

// Rebuilds the shared demo when its data is older than DEMO_RESET_HOURS and nobody has signed in to it
// in the last two hours, so a reset never happens in the middle of a presentation.
export async function refreshSharedDemoIfStale(now = new Date()) {
  if (env.DEMO_AUTO_SEED !== 'true' || !env.DEMO_PASSWORD) return false;
  const user = await User.findOne({ email: env.DEMO_EMAIL }).lean();
  if (user && !user.isDemo) {
    console.error(`DEMO_EMAIL ${env.DEMO_EMAIL} belongs to a real account, so the demo was not created.`);
    return false;
  }
  if (user) {
    const fresh = user.demoSeededAt && now.getTime() - user.demoSeededAt.getTime() < env.DEMO_RESET_HOURS * HOUR;
    if (fresh) return false;
    const inUse = await RefreshToken.exists({ userId: user._id, createdAt: { $gt: new Date(now.getTime() - 2 * HOUR) } });
    if (inUse) return false;
    // Claim the reset, so two API instances never rebuild the same account at once.
    const claimed = await User.updateOne({ _id: user._id, demoSeededAt: user.demoSeededAt ?? { $exists: false } }, { $set: { demoSeededAt: now } });
    if (!claimed.modifiedCount) return false;
  }
  const result = await seedSharedDemo(env.DEMO_PASSWORD, now);
  if (user) await revokeAllSessions(result.userId, 'demo-reset');
  console.log(`Demo account ready: ${result.email} (${result.meals} meals, ${result.symptoms} symptoms, all synthetic).`);
  return true;
}

// ---------------------------------------------------------------- per-visitor sandboxes

export async function createSandbox(now = new Date()) {
  if (env.DEMO_SANDBOX !== 'on') throw new ApiError(404, 'NOT_FOUND', 'The demo is switched off on this server');
  const active = await User.countDocuments({ demoKind: 'sandbox', demoExpiresAt: { $gt: now } });
  if (active >= env.DEMO_SANDBOX_MAX) throw new ApiError(503, 'DEMO_BUSY', 'The demo is busy right now. Try again in a little while, or create a free account');
  const tag = crypto.randomBytes(6).toString('hex');
  const user = await User.create({
    name: 'Demo visitor (synthetic)',
    email: `visitor-${tag}@demo.gutgenome.invalid`,
    // A random password nobody knows; sandboxes are only reachable through the session made here.
    passwordHash: await hashPassword(crypto.randomBytes(24).toString('base64url')),
    isDemo: true,
    demoKind: 'sandbox',
    demoExpiresAt: new Date(now.getTime() + env.DEMO_SANDBOX_HOURS * HOUR),
  });
  try {
    await populateDemo(user._id, now);
  } catch (err) {
    await deleteAccountCompletely(user._id);
    throw err;
  }
  return (await User.findById(user._id).lean())!;
}

export async function cleanupExpiredSandboxes(now = new Date()) {
  const expired = await User.find({ demoKind: 'sandbox', demoExpiresAt: { $lte: now } }).select('_id').limit(200).lean();
  for (const u of expired) await deleteAccountCompletely(u._id);
  if (expired.length) securityEvent('demo.sandboxes_deleted', { count: expired.length });
  return expired.length;
}

// Background jobs, started once by server.ts. Timers are unref'd so they never keep the process alive.
export function startDemoJobs() {
  const run = (label: string, job: () => Promise<unknown>) => job().catch((err) => console.error(`${label} failed:`, err.message));
  run('Demo sandbox clean-up', () => cleanupExpiredSandboxes());
  run('Demo account refresh', () => refreshSharedDemoIfStale());
  setInterval(() => run('Demo sandbox clean-up', () => cleanupExpiredSandboxes()), 10 * 60 * 1000).unref();
  setInterval(() => run('Demo account refresh', () => refreshSharedDemoIfStale()), 60 * 60 * 1000).unref();
}
