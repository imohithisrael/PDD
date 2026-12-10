import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, app, auth, hoursAgo, signUp, startDb, stopDb } from './helpers.js';

beforeAll(() => startDb('datatransfer'));
afterAll(() => stopDb());

const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const upload = (token: string, kind: string, content: string | Buffer, filename = 'data.csv', contentType = 'text/csv') =>
  request(app).post(api(`/data/import/${kind}`)).set(auth(token)).attach('file', Buffer.isBuffer(content) ? content : Buffer.from(content), { filename, contentType });

describe('CSV import', () => {
  it('imports every valid row and refreshes the history', async () => {
    const { token } = await signUp();
    const res = await upload(token, 'water', `date,amount_ml\n${day(2)} 08:00,250\n${day(1)},500\n\n`);
    expect(res.status).toBe(201);
    expect(res.body.data.imported).toBe(2);
    const list = await request(app).get(api('/hydration')).set(auth(token));
    expect(list.body.data.map((w: any) => w.quantityMl).sort()).toEqual([250, 500]);

    const sym = await upload(token, 'symptoms', `date,symptom,severity\r\n${day(1)} 22:40,Bloating,5\r\n`);
    expect(sym.status).toBe(201);
    const saved = await request(app).get(api('/symptoms')).set(auth(token));
    expect(saved.body.data[0].symptomType).toBe('bloating');
    expect((await upload(token, 'sleep', `date,hours,quality\n${day(1)},7.5,4\n`)).status).toBe(201);
    expect((await upload(token, 'mood', `date,mood,stress\n${day(1)},4,3\n`)).status).toBe(201);
  });

  it('rejects the whole file when any row is wrong and says which line', async () => {
    const { token } = await signUp();
    const res = await upload(token, 'sleep', `date,hours,quality\n${day(1)},7,4\n${day(2)},30,4\nyesterday,7,4\n${day(3)},7,9\n${day(4)},7\n`);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/4 rows need fixing/);
    expect(res.body.error.details.map((e: any) => e.line)).toEqual([3, 4, 5, 6]);
    expect((await request(app).get(api('/wellness/sleep')).set(auth(token))).body.data).toHaveLength(0);
    const future = await upload(token, 'water', `date,amount_ml\n2099-01-01,250\n`);
    expect(future.body.error.details[0].message).toMatch(/future/);
    const formula = await upload(token, 'symptoms', `date,symptom,severity\n${day(1)},=HYPERLINK("x"),5\n`);
    expect(formula.status).toBe(400);
  });

  it('checks the header, the file type, the size and the import type', async () => {
    const { token } = await signUp();
    expect((await upload(token, 'water', 'when,ml\n2026-01-01,250\n')).body.error.details[0].message).toMatch(/first row/);
    expect((await upload(token, 'water', 'date,amount_ml\n')).status).toBe(400);
    expect((await upload(token, 'water', 'date,amount_ml\n2026-01-01,250\n', 'data.exe', 'application/octet-stream')).body.message).toMatch(/Only .csv/);
    expect((await upload(token, 'water', 'date,amount_ml\n2026-01-01,250\n', 'data.csv', 'image/png')).body.message).toMatch(/does not look like a CSV/);
    expect((await upload(token, 'water', Buffer.from([0x64, 0x00, 0x01, 0x02]))).body.message).toMatch(/not a text CSV/);
    expect((await upload(token, 'water', Buffer.from([0x64, 0x61, 0xff, 0xfe, 0x0a]))).body.message).toMatch(/UTF-8/);
    const big = 'date,amount_ml\n' + `${day(1)},250\n`.repeat(30000);
    expect((await upload(token, 'water', big)).status).toBe(413);
    const many = 'date,amount_ml\n' + `${day(1)},250\n`.repeat(1001);
    expect((await upload(token, 'water', many)).body.error.details[0].message).toMatch(/at most 1000/);
    expect((await upload(token, 'meals', 'date\n')).status).toBe(404);
    expect((await upload(token, '__proto__', 'date\n')).status).toBe(404);
    expect((await request(app).post(api('/data/import/water')).set(auth(token))).body.message).toMatch(/Choose a CSV/);
    expect((await request(app).post(api('/data/import/water')).attach('file', Buffer.from('x'), 'a.csv')).status).toBe(401);
  });

  it('serves a template for each kind', async () => {
    const { token } = await signUp();
    const kinds = await request(app).get(api('/data/import/kinds')).set(auth(token));
    expect(kinds.body.data.map((k: any) => k.kind)).toEqual(['water', 'sleep', 'mood', 'symptoms']);
    const t = await request(app).get(api('/data/import/template/symptoms')).set(auth(token));
    expect(t.headers['content-type']).toMatch(/text\/csv/);
    expect(t.text.split('\n')[0]).toBe('date,symptom,severity');
    // The template itself must import cleanly.
    expect((await upload(token, 'symptoms', t.text.replace(/2026-11-2\d/g, day(1)))).status).toBe(201);
  });
});

describe('full data export', () => {
  it('returns only the signed-in user data, without internal fields', async () => {
    const a = await signUp('a');
    const b = await signUp('b');
    await request(app).post(api('/meals')).set(auth(a.token)).send({ mealCategory: 'lunch', mealTime: hoursAgo(2), foodItems: [{ foodId: 'curd-rice', quantity: 1 }] });
    await request(app).post(api('/hydration')).set(auth(b.token)).send({ quantity: 300, unit: 'ml', recordedAt: hoursAgo(1) });
    const res = await request(app).get(api('/data/export/all')).set(auth(a.token));
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="gutgenome-export-/);
    const body = JSON.parse(res.text);
    expect(body.format).toBe('gutgenome-export-1');
    expect(body.meals).toHaveLength(1);
    expect(body.water).toHaveLength(0);
    expect(body.meals[0].userId).toBeUndefined();
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|tokenHash/);
  });
});

describe('logging calendar', () => {
  it('counts records per day and works out the streak', async () => {
    const { token } = await signUp();
    for (const h of [1, 25, 49]) await request(app).post(api('/hydration')).set(auth(token)).send({ quantity: 250, unit: 'ml', recordedAt: hoursAgo(h) });
    await request(app).post(api('/symptoms')).set(auth(token)).send({ symptomType: 'gas', severity: 6, date: hoursAgo(1) });
    const res = await request(app).get(api('/dashboard/logging-calendar?days=30')).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.days.length).toBeGreaterThanOrEqual(30);
    expect(res.body.data.activeDays).toBeGreaterThanOrEqual(3);
    expect(res.body.data.streak).toBeGreaterThanOrEqual(3);
    const last = res.body.data.days.filter((d: any) => d.records > 0).at(-1);
    expect(last.maxSeverity).toBe(6);
    expect(last.kinds).toEqual(expect.arrayContaining(['water', 'symptom']));
  });
});
