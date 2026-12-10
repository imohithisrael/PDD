import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Meal } from '../../src/models/Tracking.js';
import { User } from '../../src/models/User.js';
import { DEMO_EMAIL, seedDemo } from '../../src/seed/seedDemo.js';
import { api, app, auth, startDb, stopDb } from './helpers.js';

beforeAll(() => startDb('demo'));
afterAll(() => stopDb());

describe('demo seed', () => {
  it('creates a flagged synthetic account with 90 days of records, and resets cleanly when run again', async () => {
    const first = await seedDemo('DemoPass2026');
    expect(first.meals).toBeGreaterThan(120);
    const login = await request(app).post(api('/auth/login')).send({ email: DEMO_EMAIL, password: 'DemoPass2026' });
    expect(login.body.data.user.isDemo).toBe(true);
    const overview = (await request(app).get(api('/dashboard/overview?days=14')).set(auth(login.body.data.accessToken))).body.data;
    expect(overview.gutScore.score).toBeGreaterThan(0);
    const before = await Meal.countDocuments({ userId: first.userId });
    await seedDemo('DemoPass2026');
    expect(await Meal.countDocuments({ userId: first.userId })).toBe(before); // replaced, not doubled
  });

  it('refuses to overwrite a real account that uses the demo email', async () => {
    await User.deleteMany({ email: DEMO_EMAIL });
    await request(app).post(api('/auth/register')).send({ name: 'Real person', email: DEMO_EMAIL, password: 'RealPass2026' });
    await expect(seedDemo('DemoPass2026')).rejects.toThrow(/real account/);
  });
});
