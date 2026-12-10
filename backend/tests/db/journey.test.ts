import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, app, auth, hoursAgo, signUp, startDb, startFakeAi, stopDb } from './helpers.js';

const ai = startFakeAi();
beforeAll(async () => {
  await startDb('journey');
  await ai.start();
});
afterAll(async () => {
  await ai.stop();
  await stopDb();
});

describe('gut score API', () => {
  it('says "not enough data" for a new user, then stores one repeatable score per day', async () => {
    const { token } = await signUp();
    const first = await request(app).post(api('/gut-score/calculate')).set(auth(token));
    expect(first.body.data.score).toBeNull();
    const send = (path: string, body: object) => request(app).post(api(path)).set(auth(token)).send(body);
    for (let d = 0; d < 4; d++) {
      const h = d * 24 + 3;
      await send('/meals', { mealCategory: 'lunch', mealTime: hoursAgo(h), foodItems: [{ foodId: 'ragi-mudde', quantity: 1 }, { foodId: 'sambar', quantity: 1 }] });
      await send('/wellness/sleep', { sleepDuration: 7.5, sleepQuality: 4, recordedAt: hoursAgo(h) });
      await send('/wellness/mood', { mood: 4, stressLevel: 3, recordedAt: hoursAgo(h) });
      await send('/hydration', { quantity: 2.2, unit: 'l', recordedAt: hoursAgo(h) });
    }
    const a = await request(app).post(api('/gut-score/calculate')).set(auth(token));
    const b = await request(app).post(api('/gut-score/calculate')).set(auth(token));
    expect(a.body.data.score).toBeGreaterThan(0);
    expect(a.body.data.score).toBe(b.body.data.score);
    expect(a.body.data.factors).toHaveLength(7);
    expect((await request(app).get(api('/gut-score/history')).set(auth(token))).body.data).toHaveLength(1);
  });
});

// The 19-step journey from the project brief, run against the real API and database.
describe('complete user journey', () => {
  it('works end to end', async () => {
    const agent = request.agent(app);
    const email = `journey${Date.now()}@example.com`;

    // 1. Register
    const reg = await agent.post(api('/auth/register')).send({ name: 'Priya', email, password: 'Journey2026' });
    expect(reg.status).toBe(201);
    // 2. Log in
    const login = await agent.post(api('/auth/login')).send({ email, password: 'Journey2026' });
    let token = login.body.data.accessToken as string;
    const call = (method: 'get' | 'post' | 'put' | 'delete', path: string, body?: object) => (agent as any)[method](api(path)).set(auth(token)).send(body);
    // 3. Onboarding
    const onboard = await call('put', '/users/profile', {
      age: 21, body: { heightCm: 160, weightKg: 55, activityLevel: 'light' },
      dietaryProfile: { dietType: 'vegetarian', goals: ['less bloating'] },
      preferences: { mealSchedule: { breakfast: '08:00', lunch: '13:00', dinner: '20:00' } },
      settings: { onboardingComplete: true },
    });
    expect(onboard.body.data.settings.onboardingComplete).toBe(true);
    // 4. Dashboard
    expect((await call('get', '/dashboard/overview')).status).toBe(200);
    // 5. Breakfast
    const breakfast = await call('post', '/meals', { mealCategory: 'breakfast', mealTime: hoursAgo(5), foodItems: [{ foodId: 'idli', quantity: 2 }, { foodId: 'coconut-chutney', quantity: 1 }] });
    expect(breakfast.status).toBe(201);
    // 6. Water
    expect((await call('post', '/hydration', { quantity: 500, unit: 'ml', recordedAt: hoursAgo(4) })).status).toBe(201);
    // 7. Symptom
    expect((await call('post', '/symptoms', { symptomType: 'bloating', severity: 4, date: hoursAgo(3), associatedMealId: breakfast.body.data._id })).status).toBe(201);
    // 8. Sleep and stress
    expect((await call('post', '/wellness/sleep', { sleepDuration: 6.5, sleepQuality: 3, recordedAt: hoursAgo(6) })).status).toBe(201);
    expect((await call('post', '/wellness/mood', { mood: 3, stressLevel: 6, recordedAt: hoursAgo(2) })).status).toBe(201);
    // 9. Analytics
    const analytics = await call('get', '/dashboard/analytics?days=7');
    expect(analytics.body.data.series.some((d: any) => d.meals === 1)).toBe(true);
    // 10. Food reaction analysis, 11. saved
    const sim = await call('post', '/ai/food-reaction', { foods: [{ foodId: 'curd-rice', servings: 1 }], mealHour: 13 });
    expect(sim.status).toBe(201);
    expect(sim.body.data.predictionId).toBeTruthy();
    // 12. Prediction history
    expect((await call('get', '/ai/predictions/history')).body.data).toHaveLength(1);
    // 13. Edit a meal
    const edited = await call('put', `/meals/${breakfast.body.data._id}`, { foodItems: [{ foodId: 'idli', quantity: 3 }] });
    expect(edited.body.data.foodItems[0].quantity).toBe(3);
    // 14. Delete an incorrect record
    const wrong = await call('post', '/hydration', { quantity: 5000, unit: 'ml', recordedAt: hoursAgo(1) });
    expect((await call('delete', `/hydration/${wrong.body.data._id}`)).status).toBe(200);
    // 15. Generate a report, 16. download it
    const report = await call('post', '/reports/generate', { reportType: 'daily', format: 'pdf' });
    expect(report.status).toBe(201);
    const file = await call('get', `/reports/${report.body.data._id}/download`);
    expect(file.headers['content-type']).toBe('application/pdf');
    // 17. Update settings
    const prefs = await call('put', '/users/preferences', { theme: 'dark', units: 'l' });
    expect(prefs.body.data.theme).toBe('dark');
    // Session refresh keeps working through the cookie
    token = (await agent.post(api('/auth/refresh'))).body.data.accessToken;
    expect(token).toBeTruthy();
    // 18. Log out
    expect((await agent.post(api('/auth/logout'))).status).toBe(200);
    // 19. Protected pages are closed: refresh fails, and requests without a token are refused
    expect((await agent.post(api('/auth/refresh'))).status).toBe(401);
    expect((await request(app).get(api('/dashboard/overview'))).status).toBe(401);
  });
});
