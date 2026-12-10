import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { api, app, auth, signUp, startDb, stopDb } from './helpers.js';

beforeAll(() => startDb('auth'));
afterAll(() => stopDb());

describe('registration and login', () => {
  it('registers a user, returns a token and sets an HttpOnly refresh cookie', async () => {
    const { res } = await signUp();
    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toBeTruthy();
    expect(res.body.data.user.passwordHash).toBeUndefined();
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toContain('gg_refresh=');
    expect(cookie).toContain('HttpOnly');
  });

  it('rejects weak passwords, bad emails and missing names', async () => {
    for (const body of [
      { name: 'A', email: 'a@b.com', password: 'short1' },
      { name: 'A', email: 'a@b.com', password: 'nodigitshere' },
      { name: 'A', email: 'not-an-email', password: 'Passw0rdTest' },
      { email: 'a@b.com', password: 'Passw0rdTest' },
    ]) {
      const res = await request(app).post(api('/auth/register')).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('refuses a duplicate email with 409', async () => {
    const { email } = await signUp();
    const res = await request(app).post(api('/auth/register')).send({ name: 'Dup', email, password: 'Passw0rdTest' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('gives the same error for wrong password and unknown email', async () => {
    const { email } = await signUp();
    expect((await request(app).post(api('/auth/login')).send({ email, password: 'Passw0rdTest' })).status).toBe(200);
    const wrong = await request(app).post(api('/auth/login')).send({ email, password: 'WrongPass1' });
    const unknown = await request(app).post(api('/auth/login')).send({ email: 'nobody@example.com', password: 'WrongPass1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });
});

describe('protected routes and sessions', () => {
  it('blocks protected routes without a valid token', async () => {
    expect((await request(app).get(api('/meals'))).status).toBe(401);
    expect((await request(app).get(api('/meals')).set(auth('garbage'))).status).toBe(401);
    expect((await request(app).get(api('/auth/me'))).status).toBe(401);
    expect((await request(app).get(api('/dashboard/overview'))).status).toBe(401);
  });

  it('returns the profile from /auth/me', async () => {
    const { token, email } = await signUp();
    const res = await request(app).get(api('/auth/me')).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(email);
  });

  it('refreshes a session with the cookie and rejects refresh without one', async () => {
    const { agent } = await signUp();
    const res = await agent.post(api('/auth/refresh'));
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTruthy();
    expect((await request(app).post(api('/auth/refresh'))).status).toBe(401);
  });

  it('detects refresh token reuse and revokes the whole session family', async () => {
    const reg = await request(app).post(api('/auth/register')).send({ name: 'Reuse', email: `reuse${Date.now()}@example.com`, password: 'Passw0rdTest' });
    const stolen = String(reg.headers['set-cookie']).split(';')[0];
    const first = await request(app).post(api('/auth/refresh')).set('Cookie', stolen);
    expect(first.status).toBe(200);
    const replay = await request(app).post(api('/auth/refresh')).set('Cookie', stolen);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_REVOKED');
    const newer = String(first.headers['set-cookie']).split(';')[0];
    expect((await request(app).post(api('/auth/refresh')).set('Cookie', newer)).status).toBe(401);
  });

  it('logout invalidates the refresh token', async () => {
    const reg = await request(app).post(api('/auth/register')).send({ name: 'Out', email: `out${Date.now()}@example.com`, password: 'Passw0rdTest' });
    const cookie = String(reg.headers['set-cookie']).split(';')[0];
    expect((await request(app).post(api('/auth/logout')).set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post(api('/auth/refresh')).set('Cookie', cookie)).status).toBe(401);
  });
});

describe('password reset', () => {
  it('answers the same for unknown emails, and a token works exactly once', async () => {
    const { email } = await signUp();
    const unknown = await request(app).post(api('/auth/forgot-password')).send({ email: 'ghost@example.com' });
    expect(unknown.status).toBe(200);
    expect(unknown.body.data.testToken).toBeUndefined();
    const token = (await request(app).post(api('/auth/forgot-password')).send({ email })).body.data.testToken as string;
    expect((await request(app).post(api('/auth/reset-password')).send({ token, password: 'NewPassw0rd9' })).status).toBe(200);
    expect((await request(app).post(api('/auth/login')).send({ email, password: 'Passw0rdTest' })).status).toBe(401);
    expect((await request(app).post(api('/auth/login')).send({ email, password: 'NewPassw0rd9' })).status).toBe(200);
    const again = await request(app).post(api('/auth/reset-password')).send({ token, password: 'AnotherPass1' });
    expect(again.body.error.code).toBe('INVALID_RESET_TOKEN');
  });
});

describe('rate limiting and safe errors', () => {
  it('limits repeated login attempts with 429', async () => {
    const limited = createApp({ authRateLimit: 3 });
    let last = 0;
    for (let i = 0; i < 5; i++) last = (await request(limited).post(api('/auth/login')).send({ email: 'x@example.com', password: 'whatever1' })).status;
    expect(last).toBe(429);
  });

  it('returns JSON 404 and 400 without stack traces, with security headers', async () => {
    const nf = await request(app).get(api('/nope'));
    expect(nf.status).toBe(404);
    expect(nf.body.error.code).toBe('NOT_FOUND');
    const bad = await request(app).post(api('/auth/login')).set('Content-Type', 'application/json').send('{"email":');
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).not.toContain('node_modules');
    const h = await request(app).get('/health');
    expect(h.headers['x-powered-by']).toBeUndefined();
    expect(h.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('access token checks', () => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

  it('rejects unsigned, re-signed and malformed tokens', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const { env } = await import('../../src/config/env.js');
    const { id } = await signUp();
    const tries = [
      `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: id, exp: Math.floor(Date.now() / 1000) + 600 })}.`,
      jwt.sign({ sub: id }, env.JWT_ACCESS_SECRET, { algorithm: 'HS512', expiresIn: 600 }),
      jwt.sign({ sub: id }, 'a-different-secret-of-decent-length', { algorithm: 'HS256', expiresIn: 600 }),
      jwt.sign({ sub: { $ne: null } }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: 600 }),
      jwt.sign({ sub: id }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: -10 }),
      'not.a.token',
    ];
    for (const t of tries) {
      const res = await request(app).get(api('/users/profile')).set(auth(t));
      expect(res.status, t.slice(0, 20)).toBe(401);
    }
    const good = jwt.sign({ sub: id }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: 600 });
    expect((await request(app).get(api('/users/profile')).set(auth(good))).status).toBe(200);
  });

  it('answers an unknown email and a wrong password the same way', async () => {
    const { email } = await signUp();
    const a = await request(app).post(api('/auth/login')).send({ email: 'nobody-here@example.com', password: 'Whatever123!' });
    const b = await request(app).post(api('/auth/login')).send({ email, password: 'Wrong-password-1' });
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
  });
});
