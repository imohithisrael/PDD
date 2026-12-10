import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, app, auth, signUp, startDb, startFakeAi, stopDb } from './helpers.js';

const ai = startFakeAi();
beforeAll(async () => {
  await startDb('intelligence');
  await ai.start();
});
afterAll(async () => {
  await ai.stop();
  await stopDb();
});

const post = (token: string, path: string, body: object = {}) => request(app).post(api(path)).set(auth(token)).send(body);
const get = (token: string, path: string) => request(app).get(api(path)).set(auth(token));

// Records are placed relative to 21:00 India time yesterday, so each seeded day stays inside one
// calendar day whatever time the tests run (from now, the hours would cross midnight in the morning).
const IST_MS = 5.5 * 3600 * 1000;
const ANCHOR = (() => { const t = new Date(Date.now() + IST_MS); return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - IST_MS - 3 * 3600 * 1000; })();
const hoursAgo = (h: number) => new Date(ANCHOR - h * 3600 * 1000).toISOString();

async function seedDays(token: string, days: number) {
  for (let d = 0; d < days; d++) {
    const h = d * 24 + 4;
    await post(token, '/meals', { mealCategory: 'lunch', mealTime: hoursAgo(h + 3), eatingSpeed: 'fast', foodItems: [{ foodId: 'curd-rice', quantity: 1 }] });
    await post(token, '/meals', { mealCategory: 'breakfast', mealTime: hoursAgo(h + 8), foodItems: [{ foodId: 'idli', quantity: 2 }, { foodId: 'sambar', quantity: 1 }] });
    await post(token, '/symptoms', { symptomType: 'bloating', severity: 5, date: hoursAgo(h + 1) });
    await post(token, '/wellness/sleep', { sleepDuration: 7, sleepQuality: 3, recordedAt: hoursAgo(h + 10) });
    await post(token, '/wellness/mood', { mood: 3, stressLevel: 6, recordedAt: hoursAgo(h) });
    await post(token, '/hydration', { quantity: 2, unit: 'l', recordedAt: hoursAgo(h) });
    await post(token, '/stool', { bristolType: 4, recordedAt: hoursAgo(h) });
  }
}

describe('food reaction simulator', () => {
  it('builds features from the catalogue and the user\'s records, calls all three models, and saves the result', async () => {
    const { token } = await signUp();
    await seedDays(token, 3);
    ai.calls.length = 0;
    const res = await post(token, '/ai/food-reaction', { foods: [{ foodId: 'curd-rice', servings: 1 }, { foodId: 'rasam', servings: 1 }], mealHour: 22, eatingSpeed: 'fast' });
    expect(res.status).toBe(201);
    const d = res.body.data;
    expect(d.reaction.mlModel.available).toBe(true);
    expect(d.bloating.mlModel.prediction).toBe('bloating');
    expect(d.digestion).toBeTruthy();
    expect(d.acidity.method).toBe('rule-based');
    expect(d.acidity.factors.map((f: any) => f.label)).toContain('Late meal');
    expect(d.predictionId).toBeTruthy();
    // Features came from saved records, not defaults: curd rice was eaten 3 times, each followed by bloating.
    const sent = ai.calls.find((c) => c.path === '/predict/food-reaction')!.body;
    expect(sent.features.lactose).toBe(1);
    expect(sent.features.exposures).toBe(3);
    expect(sent.features.prev_reaction_rate).toBe(1);
    expect(sent.features.eating_speed).toBe(3);
    expect(sent.features.meal_hour).toBe(22);
    expect(sent.context.historyDays).toBeGreaterThanOrEqual(3);

    const history = await get(token, '/ai/predictions/history?type=food-reaction');
    expect(history.body.data).toHaveLength(1);
    expect(history.body.data[0].method).toBe('combined');
    expect(history.body.data[0].modelVersion).toContain('acidity-rules-1.1');
  });

  it('lists every assumption it had to make for a brand-new user', async () => {
    const { token } = await signUp();
    const res = await post(token, '/ai/food-reaction', { foods: [{ foodId: 'idli', servings: 2 }], mealHour: 8, save: false });
    expect(res.body.data.assumptions).toHaveLength(3);
    expect(res.body.data.predictionId).toBeNull();
  });

  it('validates input', async () => {
    const { token } = await signUp();
    expect((await post(token, '/ai/food-reaction', { foods: [], mealHour: 8 })).status).toBe(400);
    expect((await post(token, '/ai/food-reaction', { foods: [{ foodId: 'pizza', servings: 1 }], mealHour: 8 })).status).toBe(400);
    expect((await post(token, '/ai/food-reaction', { foods: [{ foodId: 'idli', servings: 1 }], mealHour: 30 })).status).toBe(400);
  });

  it('returns 503 with a clear message when the AI service is down, and saves nothing', async () => {
    const { token } = await signUp();
    ai.setDown(true);
    try {
      const res = await post(token, '/ai/food-reaction', { foods: [{ foodId: 'idli', servings: 1 }], mealHour: 8 });
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('AI_UNAVAILABLE');
      expect((await get(token, '/ai/predictions/history')).body.data).toHaveLength(0);
    } finally {
      ai.setDown(false);
    }
  });
});

describe('history analyses and insights', () => {
  it('runs digestion, bloating, IBS and pattern analyses and saves each one', async () => {
    const { token } = await signUp();
    await seedDays(token, 3);
    expect((await post(token, '/ai/digestion-analysis')).status).toBe(201);
    expect((await post(token, '/ai/bloating-analysis')).status).toBe(201);
    expect((await post(token, '/ai/ibs-risk-explorer')).status).toBe(201);
    const insights = await post(token, '/ai/personalised-insights');
    expect(insights.status).toBe(201);
    expect(insights.body.data.savedInsights).toBeGreaterThanOrEqual(2);
    const saved = (await get(token, '/ai/insights')).body.data;
    expect(saved.some((i: any) => i.insightType === 'food-association' && i.description.includes('Curd rice'))).toBe(true);
    const types = (await get(token, '/ai/predictions/history?limit=20')).body.data.map((p: any) => p.predictionType);
    expect(types).toEqual(expect.arrayContaining(['digestion-analysis', 'bloating-analysis', 'ibs-risk', 'personalised-insights']));
    // The analysis payload carries local days and food tags, not raw database documents.
    const sent = ai.calls.filter((c) => c.path === '/analyze/patterns').at(-1)!.body;
    expect(sent.meals[0]).toMatchObject({ day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), foods: expect.any(Array) });
    expect(sent.meals[0].userId).toBeUndefined();
  });

  it('asks for a meal first when digestion analysis has nothing to analyse', async () => {
    const { token } = await signUp();
    expect((await post(token, '/ai/digestion-analysis')).status).toBe(404);
  });

  it('keeps predictions private', async () => {
    const a = await signUp();
    const b = await signUp();
    const p = (await post(a.token, '/ai/food-reaction', { foods: [{ foodId: 'idli', servings: 1 }], mealHour: 8 })).body.data.predictionId;
    expect((await get(b.token, `/ai/predictions/${p}`)).status).toBe(404);
    expect((await request(app).delete(api(`/ai/predictions/${p}`)).set(auth(b.token))).status).toBe(404);
    expect((await get(a.token, `/ai/predictions/${p}`)).status).toBe(200);
  });

  it('serves food badges and a model card', async () => {
    const { token } = await signUp();
    await seedDays(token, 3);
    const badges = (await get(token, '/ai/food-badges')).body.data.badges;
    expect(badges['curd-rice'].badge).toBe('trigger');
    const card = (await get(token, '/ai/model-card')).body.data;
    expect(card.aiServiceAvailable).toBe(true);
    expect(card.gutScore.version).toBe('v1.1');
  });
});

describe('wellness features', () => {
  it('excludes personal trigger foods from probiotic suggestions and the meal plan', async () => {
    const { token } = await signUp();
    await request(app).put(api('/users/profile')).set(auth(token)).send({ dietaryProfile: { dietType: 'vegetarian' } });
    await seedDays(token, 3);
    const pro = (await get(token, '/recommendations/probiotic')).body.data;
    expect(pro.personalised).toBe(true);
    expect(pro.suggestions.map((s: any) => s.id)).not.toContain('curd-rice');
    expect(pro.leftOut.map((s: any) => s.id)).toContain('curd-rice');
    expect(pro.suggestions.every((s: any) => s.why.length > 0)).toBe(true);
    for (let v = 0; v < 5; v++) {
      const plan = (await get(token, `/meal-plan?variant=${v}`)).body.data;
      expect(plan.excludedTriggers).toContain('curd-rice');
      expect(plan.meals.flatMap((m: any) => m.foods.map((f: any) => f.id))).not.toContain('curd-rice');
    }
    const low = (await get(token, '/meal-plan?lowFodmap=true')).body.data;
    expect(low.meals.flatMap((m: any) => m.foods).every((f: any) => f.fodmapLight === 'green')).toBe(true);
  });

  it('estimates nutrients against reference values and reports diversity', async () => {
    const { token } = await signUp();
    await seedDays(token, 2);
    const n = (await get(token, '/nutrients?days=7')).body.data;
    expect(n.loggedDays).toBe(2);
    const protein = n.nutrients.find((x: any) => x.key === 'proteinG');
    expect(protein.averagePerDay).toBeGreaterThan(0);
    expect(n.diversity.foodGroups).toEqual(expect.arrayContaining(['Fermented foods', 'Pulses']));
  });

  it('builds a water schedule from the goal and today\'s intake', async () => {
    const { token } = await signUp();
    await request(app).put(api('/users/preferences')).set(auth(token)).send({ dashboardPreferences: { hydrationGoalMl: 2400 } });
    await post(token, '/hydration', { quantity: 600, unit: 'ml', recordedAt: new Date().toISOString() });
    const w = (await get(token, '/water-schedule')).body.data;
    expect(w.goalMl).toBe(2400);
    expect(w.todayMl).toBe(600);
    expect(w.schedule).toHaveLength(8);
    expect(w.schedule.filter((s: any) => s.done)).toHaveLength(2);
  });

  it('runs a reintroduction challenge day by day and reaches a verdict', async () => {
    const { token } = await signUp();
    const c = (await post(token, '/challenges', { foodId: 'chapati' })).body.data;
    expect(c.days.map((d: any) => d.servings)).toEqual([0.5, 1, 1.5]);
    expect((await post(token, '/challenges', { foodId: 'rajma' })).status).toBe(409); // one at a time
    expect((await post(token, `/challenges/${c._id}/days`, { day: 2, eatenAt: hoursAgo(1), symptomScore: 0 })).status).toBe(400); // must go in order
    await post(token, `/challenges/${c._id}/days`, { day: 1, eatenAt: hoursAgo(50), symptomScore: 0 });
    const done = await post(token, `/challenges/${c._id}/days`, { day: 2, eatenAt: hoursAgo(26), symptomScore: 6 });
    expect(done.body.data.status).toBe('completed');
    expect(done.body.data.verdict).toBe('tolerated-small-amounts');
    expect((await post(token, `/challenges/${c._id}/days`, { day: 3, eatenAt: hoursAgo(2), symptomScore: 0 })).status).toBe(409);
    const next = (await post(token, '/challenges', { foodId: 'rajma' })).body.data;
    expect((await post(token, `/challenges/${next._id}/stop`)).body.data.status).toBe('stopped');
  });

  it('summarises cravings without claims about bacteria', async () => {
    const { token } = await signUp();
    for (let i = 0; i < 3; i++) await post(token, '/cravings', { craving: 'sweet', intensity: 3, trigger: 'stress', gaveIn: i === 0, recordedAt: hoursAgo(i * 5 + 1) });
    const s = (await get(token, '/cravings-summary')).body.data;
    expect(s.total).toBe(3);
    expect(s.byType.sweet).toBe(3);
    expect(s.gaveInRate).toBe(0.33);
    expect(s.note).toMatch(/does not say anything about gut bacteria/);
  });
});
