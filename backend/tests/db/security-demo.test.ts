import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../../src/config/env.js';
import { RefreshToken } from '../../src/models/AuthTokens.js';
import { CustomFood } from '../../src/models/CustomFood.js';
import { Challenge } from '../../src/models/Intelligence.js';
import { RateLimitHit } from '../../src/models/Security.js';
import { Meal, Symptom } from '../../src/models/Tracking.js';
import { User } from '../../src/models/User.js';
import { cleanupExpiredSandboxes, createSandbox, refreshSharedDemoIfStale, seedSharedDemo } from '../../src/services/demo.js';
import { MongoRateLimitStore } from '../../src/utils/rateLimitStore.js';
import { api, app, auth, signUp, startDb, stopDb } from './helpers.js';

beforeAll(() => startDb('security_demo'));
afterAll(() => stopDb());

const TIMEOUT = 120_000;

describe('demo sandbox ("Try the demo")', () => {
  let token = '';
  let userId = '';

  it('creates a private synthetic account with 90 days of records and signs straight in', async () => {
    const res = await request(app).post(api('/auth/demo'));
    expect(res.status).toBe(201);
    const user = res.body.data.user;
    token = res.body.data.accessToken;
    userId = user.id;
    expect(user.isDemo).toBe(true);
    expect(user.demoKind).toBe('sandbox');
    const hoursLeft = (Date.parse(user.demoExpiresAt) - Date.now()) / 3600e3;
    expect(hoursLeft).toBeGreaterThan(23);
    expect(hoursLeft).toBeLessThanOrEqual(24);
    expect(res.headers['set-cookie']?.[0]).toMatch(/gg_refresh=.*HttpOnly/);

    const meals = await Meal.countDocuments({ userId });
    expect(meals).toBeGreaterThan(300);
    const first = await Meal.findOne({ userId }).sort({ mealTime: 1 }).lean();
    expect((Date.now() - first!.mealTime.getTime()) / 86400e3).toBeGreaterThan(85);
    expect(await Symptom.countDocuments({ userId })).toBeGreaterThan(50);
    expect(await CustomFood.countDocuments({ userId })).toBe(2);
    expect(await Challenge.countDocuments({ userId, status: 'active' })).toBe(1);

    const overview = (await request(app).get(api('/dashboard/overview?days=14')).set(auth(token))).body.data;
    expect(overview.gutScore.score).toBeGreaterThan(0);
    const history = (await request(app).get(api('/gut-score/history')).set(auth(token))).body.data;
    expect(history.length).toBeGreaterThanOrEqual(30);
  }, TIMEOUT);

  it('cannot be signed into with a password', async () => {
    const user = await User.findById(userId).lean();
    const res = await request(app).post(api('/auth/login')).send({ email: user!.email, password: 'anything-at-all-1' });
    expect(res.status).toBe(401);
  });

  it('gets no password reset token', async () => {
    const user = await User.findById(userId).lean();
    const res = await request(app).post(api('/auth/forgot-password')).send({ email: user!.email });
    expect(res.status).toBe(200);
    expect(res.body.data.testToken).toBeUndefined();
  });

  it('can be ended by the visitor without a password, and its token stops working at once', async () => {
    const del = await request(app).delete(api('/users/account')).set(auth(token)).send({});
    expect(del.status).toBe(200);
    expect(await User.exists({ _id: userId })).toBeNull();
    expect(await Meal.countDocuments({ userId })).toBe(0);
    const after = await request(app).get(api('/meals')).set(auth(token));
    expect(after.status).toBe(401);
  });

  it('is deleted with all its records once it expires', async () => {
    const old = await createSandbox(new Date(Date.now() - 25 * 3600e3));
    expect(await Meal.countDocuments({ userId: old._id })).toBeGreaterThan(0);
    const removed = await cleanupExpiredSandboxes();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(await User.exists({ _id: old._id })).toBeNull();
    expect(await Meal.countDocuments({ userId: old._id })).toBe(0);
  }, TIMEOUT);

  it('refuses new sandboxes when the limit is reached', async () => {
    const before = env.DEMO_SANDBOX_MAX;
    try {
      const a = await createSandbox();
      env.DEMO_SANDBOX_MAX = await User.countDocuments({ demoKind: 'sandbox', demoExpiresAt: { $gt: new Date() } });
      const res = await request(app).post(api('/auth/demo'));
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('DEMO_BUSY');
      await User.deleteOne({ _id: a._id });
    } finally {
      env.DEMO_SANDBOX_MAX = before;
    }
  }, TIMEOUT);

  it('is switched off with DEMO_SANDBOX=off', async () => {
    const before = env.DEMO_SANDBOX;
    env.DEMO_SANDBOX = 'off';
    try {
      expect((await request(app).post(api('/auth/demo'))).status).toBe(404);
    } finally {
      env.DEMO_SANDBOX = before;
    }
  });
});

describe('shared demo login', () => {
  it('signs in, cannot be deleted and cannot reset its password', async () => {
    const seeded = await seedSharedDemo('DemoPass2026');
    const login = await request(app).post(api('/auth/login')).send({ email: env.DEMO_EMAIL, password: 'DemoPass2026' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.demoKind).toBe('shared');
    const del = await request(app).delete(api('/users/account')).set(auth(login.body.data.accessToken)).send({ password: 'DemoPass2026' });
    expect(del.status).toBe(403);
    expect(del.body.error.code).toBe('DEMO_LOCKED');
    const forgot = await request(app).post(api('/auth/forgot-password')).send({ email: env.DEMO_EMAIL });
    expect(forgot.body.data.testToken).toBeUndefined();
    expect(await Meal.countDocuments({ userId: seeded.userId })).toBeGreaterThan(300);
  }, TIMEOUT);

  it('is not rebuilt while its data is fresh', async () => {
    const before = { auto: env.DEMO_AUTO_SEED, pw: env.DEMO_PASSWORD };
    env.DEMO_AUTO_SEED = 'true';
    env.DEMO_PASSWORD = 'DemoPass2026';
    try {
      expect(await refreshSharedDemoIfStale()).toBe(false);
      // A day and a half later, with nobody signed in recently, it is rebuilt.
      const demo = await User.findOne({ email: env.DEMO_EMAIL });
      await RefreshToken.deleteMany({ userId: demo!._id });
      expect(await refreshSharedDemoIfStale(new Date(Date.now() + 36 * 3600e3))).toBe(true);
    } finally {
      env.DEMO_AUTO_SEED = before.auto;
      env.DEMO_PASSWORD = before.pw;
    }
  }, TIMEOUT);
});

describe('sessions', () => {
  it('"sign out everywhere" ends every session, including access tokens already handed out', async () => {
    const a = await signUp('everywhere');
    const second = await request(app).post(api('/auth/login')).send({ email: a.email, password: 'Passw0rdTest' });
    const out = await request(app).post(api('/auth/logout-all')).set(auth(a.token));
    expect(out.status).toBe(200);
    for (const t of [a.token, second.body.data.accessToken]) {
      const res = await request(app).get(api('/meals')).set(auth(t));
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('SESSION_REVOKED');
    }
    expect((await a.agent.post(api('/auth/refresh'))).status).toBe(401);
    // Signing in again works as normal.
    await new Promise((r) => setTimeout(r, 1100));
    const again = await request(app).post(api('/auth/login')).send({ email: a.email, password: 'Passw0rdTest' });
    expect((await request(app).get(api('/meals')).set(auth(again.body.data.accessToken))).status).toBe(200);
  });

  it('a copied refresh token replayed from another browser is treated as theft, even inside the grace window', async () => {
    const before = env.REFRESH_REUSE_GRACE_SECONDS;
    env.REFRESH_REUSE_GRACE_SECONDS = 10;
    try {
      const a = await signUp('replay');
      const cookie = a.res.headers['set-cookie'][0].split(';')[0];
      const first = await request(app).post(api('/auth/refresh')).set('Cookie', cookie).set('User-Agent', 'browser-one');
      expect(first.status).toBe(200);
      const sameBrowser = await request(app).post(api('/auth/refresh')).set('Cookie', cookie).set('User-Agent', 'browser-one');
      expect(sameBrowser.status).toBe(401); // signUp used supertest's own User-Agent, so this is a different browser too
      const stolen = await request(app).post(api('/auth/refresh')).set('Cookie', cookie).set('User-Agent', 'attacker');
      expect(stolen.status).toBe(401);
      expect((await request(app).get(api('/meals')).set(auth(first.body.data.accessToken))).status).toBe(401);
    } finally {
      env.REFRESH_REUSE_GRACE_SECONDS = before;
    }
  });

  it('the same browser refreshing twice inside the grace window keeps its session', async () => {
    const before = env.REFRESH_REUSE_GRACE_SECONDS;
    env.REFRESH_REUSE_GRACE_SECONDS = 10;
    try {
      const email = `grace-${Date.now()}@example.com`;
      const reg = await request(app).post(api('/auth/register')).set('User-Agent', 'tab-browser').send({ name: 'Grace', email, password: 'Passw0rdTest' });
      const cookie = reg.headers['set-cookie'][0].split(';')[0];
      const tab1 = await request(app).post(api('/auth/refresh')).set('Cookie', cookie).set('User-Agent', 'tab-browser');
      const tab2 = await request(app).post(api('/auth/refresh')).set('Cookie', cookie).set('User-Agent', 'tab-browser');
      expect(tab1.status).toBe(200);
      expect(tab2.status).toBe(200);
    } finally {
      env.REFRESH_REUSE_GRACE_SECONDS = before;
    }
  });
});

describe('per-account sign-in lockout', () => {
  it('locks an email after repeated failures, even for the right password, and says for how long', async () => {
    const a = await signUp('lock');
    for (let i = 0; i < env.LOGIN_LOCK_THRESHOLD; i++) {
      expect((await request(app).post(api('/auth/login')).send({ email: a.email, password: `wrong-pass-${i}` })).status).toBe(401);
    }
    const locked = await request(app).post(api('/auth/login')).send({ email: a.email, password: 'Passw0rdTest' });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(locked.body.message).toMatch(/minute/);
  });

  it('treats unknown emails the same way, so the lock does not reveal which emails exist', async () => {
    const email = `nobody-${Date.now()}@example.com`;
    for (let i = 0; i < env.LOGIN_LOCK_THRESHOLD; i++) await request(app).post(api('/auth/login')).send({ email, password: `wrong-pass-${i}` });
    const res = await request(app).post(api('/auth/login')).send({ email, password: 'whatever-123' });
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('a successful sign-in clears earlier failures', async () => {
    const a = await signUp('clear');
    for (let i = 0; i < env.LOGIN_LOCK_THRESHOLD - 1; i++) await request(app).post(api('/auth/login')).send({ email: a.email, password: `wrong-pass-${i}` });
    expect((await request(app).post(api('/auth/login')).send({ email: a.email, password: 'Passw0rdTest' })).status).toBe(200);
    expect((await request(app).post(api('/auth/login')).send({ email: a.email, password: 'wrong-again-1' })).status).toBe(401);
    expect((await request(app).post(api('/auth/login')).send({ email: a.email, password: 'Passw0rdTest' })).status).toBe(200);
  });
});

describe('contact form spam guard', () => {
  it('silently drops messages that fill the hidden field', async () => {
    const res = await request(app).post(api('/contact')).send({ name: 'Bot', email: 'bot@example.com', message: 'Buy cheap things now please', website: 'http://spam.example' });
    expect(res.status).toBe(201);
    const { default: mongoose } = await import('mongoose');
    expect(await mongoose.model('ContactMessage').countDocuments({ email: 'bot@example.com' })).toBe(0);
  });

  it('refuses messages with more than two links', async () => {
    const res = await request(app).post(api('/contact')).send({ name: 'Link', email: 'link@example.com', message: 'see http://a.example http://b.example http://c.example' });
    expect(res.status).toBe(400);
  });
});

describe('shared rate-limit store', () => {
  it('counts hits in MongoDB and resets them', async () => {
    const store = new MongoRateLimitStore('test');
    store.init({ windowMs: 60_000 } as any);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(1);
    expect((await store.increment('1.2.3.4')).totalHits).toBe(2);
    await store.decrement('1.2.3.4');
    expect((await store.get('1.2.3.4'))?.totalHits).toBe(1);
    await store.resetKey('1.2.3.4');
    expect(await store.get('1.2.3.4')).toBeUndefined();
    expect(await RateLimitHit.countDocuments({ _id: /^test:/ })).toBe(0);
  });
});
