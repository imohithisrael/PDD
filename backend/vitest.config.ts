import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    env: { NODE_ENV: 'test', GG_SKIP_TTL_INDEX: process.env.GG_SKIP_TTL_INDEX ?? '0', AI_SERVICE_URL: 'http://127.0.0.1:18765', AI_SERVICE_TIMEOUT_MS: '3000', REFRESH_REUSE_GRACE_SECONDS: process.env.REFRESH_REUSE_GRACE_SECONDS ?? '0' },
    fileParallelism: false, // test files share one MongoDB server, so they run one at a time
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
