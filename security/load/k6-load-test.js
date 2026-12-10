// GutGenome API load tests with k6 (https://k6.io).
//
//   k6 run -e API_URL=http://localhost:5000 -e SCENARIO=baseline security/load/k6-load-test.js
//
// SCENARIO: baseline (100 users for 1 minute), stress (ramps to 300), spike (jumps to 400),
//           endurance (50 users; 14 minutes in CI, set DURATION to change).
// Run it against a test deployment with API_RATE_LIMIT raised, or you only measure the rate limiter.
// Each run creates five throwaway accounts in setup() and deletes them in teardown().
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const API = `${__ENV.API_URL || 'http://localhost:5000'}/api/v1`;
const SCENARIO = __ENV.SCENARIO || 'baseline';
const PASSWORD = 'Load-Passw0rd-' + Math.floor(Math.random() * 1e6);

const profiles = {
  baseline: { executor: 'constant-vus', vus: Number(__ENV.VUS || 100), duration: __ENV.DURATION || '1m' },
  stress: { executor: 'ramping-vus', startVUs: 0, stages: [{ duration: '30s', target: 100 }, { duration: '45s', target: 200 }, { duration: '45s', target: 300 }, { duration: '30s', target: 0 }] },
  spike: { executor: 'ramping-vus', startVUs: 10, stages: [{ duration: '15s', target: 10 }, { duration: '10s', target: 400 }, { duration: '30s', target: 400 }, { duration: '10s', target: 10 }, { duration: '15s', target: 10 }] },
  endurance: { executor: 'constant-vus', vus: Number(__ENV.VUS || 50), duration: __ENV.DURATION || '14m' },
};

export const options = {
  scenarios: { [SCENARIO]: profiles[SCENARIO] },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: [SCENARIO === 'baseline' ? 'p(95)<1500' : 'p(95)<3000'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

const readTime = new Trend('read_duration', true);
const writeTime = new Trend('write_duration', true);
const errors = new Rate('app_errors');

export function setup() {
  const accounts = [];
  for (let i = 0; i < 5; i++) {
    const email = `load-${Date.now()}-${i}-${Math.floor(Math.random() * 1e6)}@example.com`;
    const r = http.post(`${API}/auth/register`, JSON.stringify({ name: 'Load Tester', email, password: PASSWORD }), { headers: { 'Content-Type': 'application/json' } });
    if (r.status !== 201) throw new Error(`could not create a test account: ${r.status} ${r.body}`);
    const token = r.json('data.accessToken');
    http.put(`${API}/users/profile`, JSON.stringify({ settings: { onboardingComplete: true } }), { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
    accounts.push({ email, token });
  }
  return { accounts };
}

export default function (data) {
  const acc = data.accounts[__VU % data.accounts.length];
  const params = { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${acc.token}` } };
  const reads = http.batch([
    ['GET', `${API}/dashboard/overview?days=7`, null, params],
    ['GET', `${API}/meals?limit=20`, null, params],
    ['GET', `${API}/foods?q=dosa&limit=20`, null, params],
    ['GET', `${API}/dashboard/logging-calendar`, null, params],
  ]);
  for (const r of reads) {
    readTime.add(r.timings.duration);
    errors.add(r.status >= 400);
    check(r, { 'read ok': (x) => x.status === 200 });
  }
  if (__ITER % 3 === 0) {
    const w = http.post(`${API}/hydration`, JSON.stringify({ quantity: 200, unit: 'ml', recordedAt: new Date().toISOString() }), params);
    writeTime.add(w.timings.duration);
    errors.add(w.status >= 400);
    check(w, { 'write ok': (x) => x.status === 201 });
  }
  sleep(1);
}

export function teardown(data) {
  for (const acc of data.accounts) {
    http.del(`${API}/users/account`, JSON.stringify({ password: PASSWORD }), { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${acc.token}` } });
  }
}
