import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, app, auth, hoursAgo, signUp, startDb, stopDb } from './helpers.js';

beforeAll(() => startDb('tracking'));
afterAll(() => stopDb());

const post = (token: string, path: string, body: object) => request(app).post(api(path)).set(auth(token)).send(body);
const get = (token: string, path: string) => request(app).get(api(path)).set(auth(token));
const put = (token: string, path: string, body: object) => request(app).put(api(path)).set(auth(token)).send(body);
const del = (token: string, path: string) => request(app).delete(api(path)).set(auth(token));

describe('meals', () => {
  it('builds nutrition, tags, plants and a meal score on the server', async () => {
    const { token } = await signUp();
    const res = await post(token, '/meals', { mealCategory: 'breakfast', mealTime: hoursAgo(2), foodItems: [{ foodId: 'idli', quantity: 2 }, { foodId: 'sambar', quantity: 1 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.foodItems[0].name).toBe('Idli');
    expect(res.body.data.foodItems[0].tags).toContain('fermented');
    expect(res.body.data.foodItems[1].plants).toContain('drumstick');
    expect(res.body.data.nutritionalEstimates.kcal).toBe(362); // 2 x 116 + 130
    expect(res.body.data.mealScore).toBeGreaterThan(0);
    const grams = await post(token, '/meals', { mealCategory: 'snack', mealTime: hoursAgo(1), foodItems: [{ foodId: 'peanuts', quantity: 60, unit: 'g' }] });
    expect(grams.body.data.foodItems[0].servings).toBe(2); // 60 g / 30 g serving
  });

  it('accepts custom foods and rejects unknown ids, empty meals and future dates', async () => {
    const { token } = await signUp();
    const base = { mealCategory: 'lunch', mealTime: hoursAgo(1) };
    expect((await post(token, '/meals', { ...base, foodItems: [{ name: 'Grandma special', quantity: 1 }] })).status).toBe(201);
    expect((await post(token, '/meals', { ...base, foodItems: [{ foodId: 'nope', quantity: 1 }] })).status).toBe(400);
    expect((await post(token, '/meals', { ...base, foodItems: [{ quantity: 1 }] })).status).toBe(400);
    expect((await post(token, '/meals', { ...base, foodItems: [] })).body.error.code).toBe('VALIDATION_ERROR');
    expect((await post(token, '/meals', { mealCategory: 'lunch', mealTime: new Date(Date.now() + 5 * 86400000).toISOString(), foodItems: [{ foodId: 'rice', quantity: 1 }] })).status).toBe(400);
  });

  it('supports edit, delete, search, category and date filters, and pagination', async () => {
    const { token } = await signUp();
    const ids: string[] = [];
    for (const [h, cat, food] of [[1, 'breakfast', 'idli'], [30, 'lunch', 'curd-rice'], [52, 'dinner', 'chapati'], [76, 'breakfast', 'plain-dosa']] as const) {
      ids.push((await post(token, '/meals', { mealCategory: cat, mealTime: hoursAgo(h), foodItems: [{ foodId: food, quantity: 1 }] })).body.data._id);
    }
    expect((await get(token, '/meals?q=curd')).body.data).toHaveLength(1);
    expect((await get(token, '/meals?q=' + encodeURIComponent('.*'))).body.data).toHaveLength(0); // search is text, not regex
    expect((await get(token, '/meals?mealCategory=breakfast')).body.data).toHaveLength(2);
    expect((await get(token, `/meals?from=${hoursAgo(60)}`)).body.data).toHaveLength(3);
    const page = await get(token, '/meals?limit=3&page=2');
    expect(page.body.data).toHaveLength(1);
    expect(page.body.meta.pagination).toMatchObject({ total: 4, pages: 2, page: 2 });
    expect((await get(token, '/meals?limit=500')).status).toBe(400);

    const edit = await put(token, `/meals/${ids[0]}`, { foodItems: [{ foodId: 'masala-dosa', quantity: 1 }], notes: 'with chutney' });
    expect(edit.status).toBe(200);
    expect(edit.body.data.foodItems[0].name).toBe('Masala dosa');
    expect(edit.body.data.nutritionalEstimates.kcal).toBe(300);
    expect(edit.body.data.mealCategory).toBe('breakfast');
    expect((await del(token, `/meals/${ids[1]}`)).status).toBe(200);
    expect((await get(token, `/meals/${ids[1]}`)).status).toBe(404);
  });
});

describe('symptoms', () => {
  it('links to the user\'s own meal and clears the link when the meal is deleted', async () => {
    const { token } = await signUp();
    const meal = (await post(token, '/meals', { mealCategory: 'lunch', mealTime: hoursAgo(3), foodItems: [{ foodId: 'rajma', quantity: 1 }] })).body.data;
    const sym = await post(token, '/symptoms', { symptomType: 'Bloating', severity: 6, date: hoursAgo(1), durationMinutes: 90, associatedMealId: meal._id });
    expect(sym.status).toBe(201);
    expect(sym.body.data.symptomType).toBe('bloating');
    await del(token, `/meals/${meal._id}`);
    expect((await get(token, `/symptoms/${sym.body.data._id}`)).body.data.associatedMealId).toBeUndefined();
  });

  it('validates severity and linked meal ownership, filters and edits', async () => {
    const a = await signUp('a');
    const b = await signUp('b');
    const mealA = (await post(a.token, '/meals', { mealCategory: 'lunch', mealTime: hoursAgo(3), foodItems: [{ foodId: 'rice', quantity: 1 }] })).body.data;
    expect((await post(b.token, '/symptoms', { symptomType: 'gas', severity: 11, date: hoursAgo(1) })).status).toBe(400);
    expect((await post(b.token, '/symptoms', { symptomType: 'gas', severity: 0, date: hoursAgo(1) })).status).toBe(400);
    expect((await post(b.token, '/symptoms', { symptomType: 'gas', severity: 3, date: hoursAgo(1), associatedMealId: mealA._id })).status).toBe(400);
    const g = (await post(b.token, '/symptoms', { symptomType: 'gas', severity: 4, date: hoursAgo(5) })).body.data;
    await post(b.token, '/symptoms', { symptomType: 'nausea', severity: 2, date: hoursAgo(4) });
    expect((await get(b.token, '/symptoms?symptomType=gas')).body.data).toHaveLength(1);
    expect((await put(b.token, `/symptoms/${g._id}`, { severity: 8 })).body.data.severity).toBe(8);
    expect((await put(b.token, `/symptoms/${g._id}`, {})).status).toBe(400);
  });
});

describe('water, sleep, mood, stool and cravings', () => {
  it('normalises litres to ml and blocks bad quantities', async () => {
    const { token } = await signUp();
    const l = await post(token, '/hydration', { quantity: 1.5, unit: 'l', recordedAt: hoursAgo(1) });
    expect(l.body.data.quantityMl).toBe(1500);
    for (const bad of [{ quantity: 0 }, { quantity: -200 }, { quantity: 9000 }, { quantity: 6, unit: 'l' }]) {
      expect((await post(token, '/hydration', { unit: 'ml', recordedAt: hoursAgo(1), ...bad })).status).toBe(400);
    }
    expect((await put(token, `/hydration/${l.body.data._id}`, { quantity: 500, unit: 'ml' })).body.data.quantityMl).toBe(500);
  });

  it('records sleep, mood, stool (with colour) and cravings with full CRUD', async () => {
    const { token } = await signUp();
    const sleep = await post(token, '/wellness/sleep', { sleepDuration: 7.5, sleepQuality: 4, recordedAt: hoursAgo(10) });
    const mood = await post(token, '/wellness/mood', { mood: 3, stressLevel: 7, recordedAt: hoursAgo(9) });
    const stool = await post(token, '/stool', { bristolType: 4, colour: 'brown', recordedAt: hoursAgo(8) });
    const craving = await post(token, '/cravings', { craving: 'sweet', intensity: 4, trigger: 'stress', recordedAt: hoursAgo(7) });
    expect([sleep.status, mood.status, stool.status, craving.status]).toEqual([201, 201, 201, 201]);
    expect((await post(token, '/stool', { bristolType: 8, recordedAt: hoursAgo(8) })).status).toBe(400);
    expect((await post(token, '/stool', { bristolType: 4, colour: 'purple', recordedAt: hoursAgo(8) })).status).toBe(400);
    expect((await post(token, '/cravings', { craving: 'sweet', intensity: 9, recordedAt: hoursAgo(1) })).status).toBe(400);
    expect((await put(token, `/stool/${stool.body.data._id}`, { bristolType: 6 })).body.data.bristolType).toBe(6);
    expect((await del(token, `/wellness/sleep/${sleep.body.data._id}`)).status).toBe(200);
    expect((await get(token, '/wellness/sleep')).body.data).toHaveLength(0);
    expect((await get(token, '/cravings?craving=sweet')).body.data).toHaveLength(1);
  });
});

describe('ids and user isolation', () => {
  it('rejects malformed ids with 400 and unknown ids with 404', async () => {
    const { token } = await signUp();
    expect((await get(token, '/meals/not-an-id')).body.error.code).toBe('INVALID_ID');
    expect((await get(token, '/meals/{"$ne":null}')).status).toBe(400);
    expect((await get(token, '/meals/aaaaaaaaaaaaaaaaaaaaaaaa')).status).toBe(404);
  });

  it('never lets one user read, edit or delete another user\'s records', async () => {
    const a = await signUp('owner');
    const b = await signUp('intruder');
    const makers: [string, object][] = [
      ['/meals', { mealCategory: 'lunch', mealTime: hoursAgo(2), foodItems: [{ foodId: 'rice', quantity: 1 }] }],
      ['/symptoms', { symptomType: 'gas', severity: 3, date: hoursAgo(2) }],
      ['/hydration', { quantity: 250, unit: 'ml', recordedAt: hoursAgo(2) }],
      ['/wellness/sleep', { sleepDuration: 7, sleepQuality: 3, recordedAt: hoursAgo(2) }],
      ['/wellness/mood', { mood: 3, stressLevel: 3, recordedAt: hoursAgo(2) }],
      ['/stool', { bristolType: 4, recordedAt: hoursAgo(2) }],
      ['/cravings', { craving: 'salty', intensity: 2, recordedAt: hoursAgo(2) }],
    ];
    for (const [path, body] of makers) {
      const id = (await post(a.token, path, body)).body.data._id;
      expect((await get(b.token, `${path}/${id}`)).status, `GET ${path}`).toBe(404);
      expect((await put(b.token, `${path}/${id}`, { notes: 'x' })).status, `PUT ${path}`).toBe(404);
      expect((await del(b.token, `${path}/${id}`)).status, `DELETE ${path}`).toBe(404);
      expect((await get(b.token, path)).body.data, `LIST ${path}`).toHaveLength(0);
      expect((await get(a.token, `${path}/${id}`)).status, `owner GET ${path}`).toBe(200);
    }
  });

  it('ignores a userId sent in the body', async () => {
    const a = await signUp('victim');
    const b = await signUp('attacker');
    const res = await post(b.token, '/hydration', { quantity: 250, unit: 'ml', recordedAt: hoursAgo(1), userId: a.id });
    expect(res.body.data.userId).toBe(b.id);
    expect((await get(a.token, '/hydration')).body.data).toHaveLength(0);
  });
});

describe('catalogue, profile and account deletion', () => {
  it('searches the catalogue with FODMAP lights', async () => {
    const { token } = await signUp();
    expect((await get(token, '/foods?q=dosa')).body.data.length).toBeGreaterThanOrEqual(3);
    expect((await get(token, '/foods/idli')).body.data.fodmapLight).toBe('green');
    expect((await get(token, '/foods?fodmap=red')).body.data.every((f: any) => f.fodmapLight === 'red')).toBe(true);
    expect((await get(token, '/foods/unknown')).status).toBe(404);
    expect((await request(app).get(api('/foods'))).status).toBe(401);
  });

  it('updates nested fields without wiping siblings, works out BMI, then deletes everything', async () => {
    const { token, email } = await signUp();
    await put(token, '/users/profile', { dietaryProfile: { dietType: 'vegetarian' }, body: { heightCm: 170, weightKg: 70 } });
    const p = await put(token, '/users/profile', { dietaryProfile: { goals: ['less bloating'] }, settings: { onboardingComplete: true }, preferences: { language: 'ta' } });
    expect(p.body.data.dietaryProfile).toMatchObject({ dietType: 'vegetarian', goals: ['less bloating'] });
    expect(p.body.data.bodyStats.bmi).toBe(24.2);
    expect(p.body.data.preferences.language).toBe('ta');
    const cleared = await put(token, '/users/profile', { body: { weightKg: null } });
    expect(cleared.body.data.bodyStats.bmi).toBeNull();

    const pref = await put(token, '/users/preferences', { theme: 'dark', dashboardPreferences: { hydrationGoalMl: 3000 } });
    expect(pref.body.data).toMatchObject({ theme: 'dark', dashboardPreferences: { hydrationGoalMl: 3000 } });
    expect((await put(token, '/users/preferences', { theme: 'neon' })).status).toBe(400);

    await post(token, '/hydration', { quantity: 250, unit: 'ml', recordedAt: hoursAgo(1) });
    expect((await request(app).delete(api('/users/account')).set(auth(token)).send({ password: 'wrong-pass-1' })).status).toBe(401);
    expect((await request(app).delete(api('/users/account')).set(auth(token)).send({ password: 'Passw0rdTest' })).status).toBe(200);
    expect((await request(app).post(api('/auth/login')).send({ email, password: 'Passw0rdTest' })).status).toBe(401);
  });
});
