import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, app, auth, hoursAgo, signUp, startDb, startFakeAi, stopDb } from './helpers.js';

const ai = startFakeAi();
beforeAll(async () => {
  await startDb('dashboard');
  await ai.start();
});
afterAll(async () => {
  await ai.stop();
  await stopDb();
});

const post = (token: string, path: string, body: object = {}) => request(app).post(api(path)).set(auth(token)).send(body);
const get = (token: string, path: string) => request(app).get(api(path)).set(auth(token));

describe('dashboard', () => {
  it('shows empty states for a new user instead of invented numbers', async () => {
    const { token } = await signUp();
    const o = (await get(token, '/dashboard/overview')).body.data;
    expect(o.gutScore).toBeNull();
    expect(o.counts).toEqual({ meals: 0, symptoms: 0, waterEntries: 0, sleepEntries: 0 });
    expect(o.sleep.averageHours).toBeNull();
    expect(o.mealScore.average).toBeNull();
    const twin = (await get(token, '/dashboard/digital-gut-twin')).body.data;
    expect(twin.dataCompleteness.overall).toBe(0);
    expect(twin.observations).toHaveLength(0);
  });

  it('updates straight away when records are added', async () => {
    const { token } = await signUp();
    await post(token, '/meals', { mealCategory: 'lunch', mealTime: hoursAgo(2), foodItems: [{ foodId: 'sambar', quantity: 1 }, { foodId: 'rice', quantity: 1 }] });
    await post(token, '/hydration', { quantity: 750, unit: 'ml', recordedAt: new Date().toISOString() });
    await post(token, '/symptoms', { symptomType: 'gas', severity: 3, date: hoursAgo(1) });
    const o = (await get(token, '/dashboard/overview')).body.data;
    expect(o.counts.meals).toBe(1);
    expect(o.hydration.todayMl).toBe(750);
    expect(o.frequentSymptoms[0]).toEqual({ type: 'gas', count: 1 });
    expect(o.recentFoods).toEqual(['Sambar', 'Steamed rice']);
    expect(o.plantsThisWeek.plants).toEqual(expect.arrayContaining(['toor dal', 'rice']));
    const a = (await get(token, '/dashboard/analytics?days=7')).body.data;
    expect(a.series.length).toBeGreaterThanOrEqual(7);
    expect(a.series.reduce((s: number, d: any) => s + d.meals, 0)).toBe(1);
    expect(a.symptomTypes.gas).toBe(1);
    const act = (await get(token, '/dashboard/recent-activity')).body.data;
    expect(act.map((x: any) => x.kind)).toEqual(expect.arrayContaining(['meal', 'water', 'symptom']));
  });

  it('builds the Digital Gut Twin from saved records and explains each observation', async () => {
    const { token } = await signUp();
    for (let d = 0; d < 6; d++) {
      await post(token, '/meals', { mealCategory: 'dinner', mealTime: hoursAgo(d * 24 + 1), foodItems: [{ foodId: 'curd-rice', quantity: 1 }] });
      await post(token, '/wellness/sleep', { sleepDuration: 5.5, sleepQuality: 2, recordedAt: hoursAgo(d * 24 + 12) });
      await post(token, '/symptoms', { symptomType: 'bloating', severity: 6, date: hoursAgo(d * 24) });
    }
    const twin = (await get(token, '/dashboard/digital-gut-twin')).body.data;
    expect(twin.frequentFoods[0]).toEqual({ name: 'Curd rice', count: 6 });
    expect(twin.symptomPattern[0]).toMatchObject({ type: 'bloating', count: 6, averageSeverity: 6 });
    expect(twin.foodResponse.available).toBe(true);
    expect(twin.observations.length).toBeGreaterThanOrEqual(2);
    expect(twin.observations.every((o: any) => o.source)).toBe(true);
    expect(twin.dataCompleteness.byType.meals).toBe(0.2);
    expect(twin.howItWorks).toMatch(/not a model of your gut bacteria/);
  });
});

describe('reports', () => {
  it('generates, previews, downloads (PDF and CSV), lists and deletes reports', async () => {
    const { token } = await signUp();
    await post(token, '/meals', { mealCategory: 'lunch', mealTime: hoursAgo(5), foodItems: [{ foodId: 'curd-rice', quantity: 1 }] });
    await post(token, '/symptoms', { symptomType: 'bloating', severity: 6, date: hoursAgo(3) });

    const pdf = (await post(token, '/reports/generate', { reportType: 'weekly', format: 'pdf' })).body.data;
    expect(pdf.metadata).toMatchObject({ meals: 1, symptoms: 1 });
    const file = await get(token, `/reports/${pdf._id}/download`).buffer(true).parse((res, cb) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(file.headers['content-type']).toBe('application/pdf');
    expect((file.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const csv = (await post(token, '/reports/generate', { reportType: 'meal-history', format: 'csv' })).body.data;
    const csvFile = await get(token, `/reports/${csv._id}/download`);
    expect(csvFile.headers['content-type']).toContain('text/csv');
    expect(csvFile.text).toContain('Curd rice');

    const preview = (await get(token, `/reports/${pdf._id}/preview`)).body.data;
    expect(preview.summary.meals).toBe(1);
    expect((await get(token, '/reports')).body.data).toHaveLength(2);
    expect((await request(app).delete(api(`/reports/${csv._id}`)).set(auth(token))).status).toBe(200);
    expect((await get(token, '/reports')).body.data).toHaveLength(1);
  });

  it('validates report requests and keeps reports private', async () => {
    const a = await signUp();
    const b = await signUp();
    expect((await post(a.token, '/reports/generate', { reportType: 'weekly', format: 'docx' })).status).toBe(400);
    expect((await post(a.token, '/reports/generate', { reportType: 'nope', format: 'pdf' })).status).toBe(400);
    expect((await post(a.token, '/reports/generate', { reportType: 'weekly', format: 'pdf', from: '2026-12-01', to: '2025-01-01' })).status).toBe(400);
    expect((await post(a.token, '/reports/generate', { reportType: 'weekly', format: 'pdf', from: '2020-01-01', to: '2026-01-01' })).status).toBe(400);
    const r = (await post(a.token, '/reports/generate', { reportType: 'daily', format: 'pdf' })).body.data;
    expect((await get(b.token, `/reports/${r._id}/download`)).status).toBe(404);
  });
});
