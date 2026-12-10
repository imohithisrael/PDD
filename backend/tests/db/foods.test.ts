import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, app, auth, hoursAgo, signUp, startDb, stopDb } from './helpers.js';

beforeAll(() => startDb('foods'));
afterAll(() => stopDb());

const post = (token: string, path: string, body: object) => request(app).post(api(path)).set(auth(token)).send(body);
const get = (token: string, path: string) => request(app).get(api(path)).set(auth(token));
const put = (token: string, path: string, body: object) => request(app).put(api(path)).set(auth(token)).send(body);
const del = (token: string, path: string) => request(app).delete(api(path)).set(auth(token));

const kozhukattai = {
  name: 'Amma kozhukattai',
  category: 'sweet',
  diet: 'vegan',
  serving: '2 pieces (90 g)',
  servingG: 90,
  nutrition: { kcal: 180, proteinG: 2.5, fibreG: 1.5 },
  fodmap: 0,
  fat: 1,
  tags: ['added-sugar'],
  plants: ['Rice', 'coconut', 'jaggery'],
};

describe('food catalogue endpoint', () => {
  it('ranks results, filters by category and caps the result size', async () => {
    const { token } = await signUp();
    const tea = await get(token, '/foods?q=tea');
    expect(tea.status).toBe(200);
    expect(tea.body.data[0].id).toBe('masala-chai');
    const soft = await get(token, '/foods?category=soft-drink&limit=3');
    expect(soft.body.data).toHaveLength(3);
    expect(soft.body.data.every((f: any) => f.category === 'soft-drink')).toBe(true);
    const cats = await get(token, '/foods/categories');
    expect(cats.body.data.groups.Drinks).toContain('alcohol');
    expect((await get(token, '/foods?q=' + 'a'.repeat(500))).status).toBe(200);
  });

  it('needs a login', async () => {
    expect((await request(app).get(api('/foods'))).status).toBe(401);
    expect((await request(app).get(api('/my-foods'))).status).toBe(401);
  });
});

describe('saved foods', () => {
  it('saves a food, blocks duplicate names and uses it in a meal like a catalogue food', async () => {
    const { token } = await signUp();
    const saved = await post(token, '/my-foods', kozhukattai);
    expect(saved.status).toBe(201);
    expect(saved.body.data.plants).toEqual(['rice', 'coconut', 'jaggery']);
    expect(saved.body.data.nutrition.ironMg).toBe(0);
    expect((await post(token, '/my-foods', { ...kozhukattai, name: 'AMMA KOZHUKATTAI' })).status).toBe(409);

    const list = await get(token, '/my-foods/as-catalogue');
    const id = list.body.data[0].id as string;
    expect(id).toBe(`my-${saved.body.data._id}`);
    expect(list.body.data[0].fodmapLight).toBe('green');

    const meal = await post(token, '/meals', { mealCategory: 'snack', mealTime: hoursAgo(1), foodItems: [{ foodId: id, quantity: 180, unit: 'g' }] });
    expect(meal.status).toBe(201);
    expect(meal.body.data.foodItems[0].servings).toBe(2);
    expect(meal.body.data.nutritionalEstimates.kcal).toBe(360);
    expect(meal.body.data.foodItems[0].tags).toContain('added-sugar');
  });

  it('keeps saved foods private to their owner', async () => {
    const a = await signUp('a');
    const b = await signUp('b');
    const saved = await post(a.token, '/my-foods', kozhukattai);
    const id = `my-${saved.body.data._id}`;
    expect((await get(b.token, '/my-foods')).body.data).toHaveLength(0);
    expect((await get(b.token, `/my-foods/${saved.body.data._id}`)).status).toBe(404);
    expect((await put(b.token, `/my-foods/${saved.body.data._id}`, { name: 'stolen' })).status).toBe(404);
    expect((await del(b.token, `/my-foods/${saved.body.data._id}`)).status).toBe(404);
    const meal = await post(b.token, '/meals', { mealCategory: 'snack', mealTime: hoursAgo(1), foodItems: [{ foodId: id, quantity: 1 }] });
    expect(meal.status).toBe(400);
    expect((await post(b.token, '/meals', { mealCategory: 'snack', mealTime: hoursAgo(1), foodItems: [{ foodId: 'my-not-an-id', quantity: 1 }] })).status).toBe(400);
  });

  it('validates fields, edits and deletes', async () => {
    const { token } = await signUp();
    expect((await post(token, '/my-foods', { ...kozhukattai, category: 'potion' })).status).toBe(400);
    expect((await post(token, '/my-foods', { ...kozhukattai, tags: ['magic'] })).status).toBe(400);
    expect((await post(token, '/my-foods', { ...kozhukattai, servingG: 0 })).status).toBe(400);
    expect((await post(token, '/my-foods', { ...kozhukattai, name: 'x' })).status).toBe(400);
    const saved = await post(token, '/my-foods', kozhukattai);
    const edited = await put(token, `/my-foods/${saved.body.data._id}`, { serving: '3 pieces (135 g)', servingG: 135 });
    expect(edited.status).toBe(200);
    expect(edited.body.data.servingG).toBe(135);
    expect((await del(token, `/my-foods/${saved.body.data._id}`)).status).toBe(200);
    expect((await get(token, '/my-foods')).body.data).toHaveLength(0);
  });
});
