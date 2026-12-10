import http from 'node:http';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { connectDb, disconnectDb } from '../../src/config/db.js';

// Point TEST_MONGO_BASE at any MongoDB server. Each test file uses its own database and drops it afterwards.
const BASE = process.env.TEST_MONGO_BASE ?? 'mongodb://127.0.0.1:27017';

export async function startDb(name: string) {
  try {
    await connectDb(`${BASE}/gutgenome_test_${name}`);
  } catch (err) {
    throw new Error(`Database tests need MongoDB at ${BASE}. Start MongoDB (or set TEST_MONGO_BASE) and run again. Original error: ${(err as Error).message}`);
  }
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export async function stopDb() {
  await mongoose.connection.dropDatabase();
  await disconnectDb();
}

export const app = createApp();
export const api = (path = '') => `/api/v1${path}`;

let counter = 0;
export async function signUp(label = 'user') {
  const email = `${label}${++counter}-${Date.now()}@example.com`;
  const agent = request.agent(app);
  const res = await agent.post(api('/auth/register')).send({ name: 'Test User', email, password: 'Passw0rdTest' });
  return { agent, email, token: res.body.data.accessToken as string, id: res.body.data.user.id as string, res };
}
export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000).toISOString();

// A small stand-in for the Flask service so API tests are fast and repeatable. It returns the same
// response shapes as the real service and records what it was sent. The real service has its own tests.
export function startFakeAi(port = 18765) {
  const calls: { path: string; body: any }[] = [];
  let down = false;
  const prediction = (body: any, classes: string[]) => ({
    modelId: 'x', inputs: body.features,
    ruleBased: { version: 'rules-1.0', level: body.features.fodmap >= 1.5 ? 'likely' : 'unlikely', score: Math.round(body.features.fodmap * 2), maxScore: 12, factors: [{ feature: 'fodmap', label: 'High FODMAP foods', points: 2, note: 'x' }] },
    mlModel: { available: true, modelVersion: 'fake-1.0.0', prediction: classes[1], classProbabilities: { [classes[0]]: 0.3, [classes[1]]: 0.7 }, confidence: 0.7, contributions: [] },
    dataSufficiency: { level: body.context?.historyDays >= 14 ? 'adequate' : 'limited', historyDays: body.context?.historyDays ?? 0, mealCount: body.context?.mealCount ?? 0, note: 'x' },
    explanation: 'fake', limitations: [], disclaimer: 'x',
  });
  const foodsFrom = (body: any) => {
    const map = new Map<string, any>();
    for (const m of body.meals ?? []) for (const f of m.foods) {
      const k = (f.id ?? f.name).toLowerCase();
      const x = map.get(k) ?? { key: k, label: f.name, exposures: 0, reactions: 0, reactionRate: 0, baselineRate: 0.1, patternStrength: 'insufficient', badge: 'not-enough-data' };
      x.exposures++;
      map.set(k, x);
    }
    for (const x of map.values()) if (x.key === 'curd-rice' && x.exposures >= 3) Object.assign(x, { reactions: x.exposures, reactionRate: 1, patternStrength: 'strong', badge: 'trigger' });
    return [...map.values()];
  };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      calls.push({ path: req.url!, body });
      if (down) {
        res.writeHead(500).end('{}');
        return;
      }
      const send = (o: unknown) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(o));
      const p = req.url!;
      if (p === '/predict/food-reaction') return send(prediction(body, ['no-reaction', 'reaction']));
      if (p === '/predict/bloating') return send(prediction(body, ['no-bloating', 'bloating']));
      if (p === '/predict/digestion') return send(prediction(body, ['settled', 'mild-discomfort', 'marked-discomfort']));
      if (p === '/analyze/patterns')
        return send({
          observation: { daysWithRecords: 3 },
          foodAssociations: { foods: foodsFrom(body), tagGroups: [], dataSufficiency: { level: 'limited', note: 'x' }, method: 'x', reactionWindowHours: 6 },
          correlations: [{ x: 'stress', y: 'symptom_burden', available: true, r: 0.5, ci95: [0.2, 0.7], interpretation: 'On days with higher stress, symptom load tended to be higher. This is a correlation. It does not show that one causes the other.' }],
        });
      if (p === '/analyze/bloating-triggers') return send({ windowHours: 4, foodAssociations: { foods: [] }, contextFactors: [] });
      if (p === '/analyze/ibs-risk') return send({ available: false, rulesVersion: 'ibs-indicator-1.0', daysWithRecords: 2 });
      if (p === '/analyze/best-worst-days') return send({ available: false, daysWithRecords: 2 });
      if (p === '/models') return send({ digestion: { version: 'digestion-1.0.0' } });
      res.writeHead(404).end('{}');
    });
  });
  return {
    calls,
    setDown: (v: boolean) => (down = v),
    start: () => new Promise<void>((resolve) => server.listen(port, '127.0.0.1', () => resolve())),
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
