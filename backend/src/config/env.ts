import 'dotenv/config';
import { z } from 'zod';

// All settings come from environment variables. Nothing secret is hardcoded.
// Empty values in .env files or compose (KEY=) count as not set.
const optional = <T extends z.ZodTypeAny>(t: T) => z.preprocess((v) => (v === '' ? undefined : v), t.optional());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().default('mongodb://127.0.0.1:27017/gutgenome'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(7),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  // A bare host name (as Render's blueprint provides) is treated as https.
  AI_SERVICE_URL: z
    .string()
    .default('http://127.0.0.1:8000')
    .transform((u) => (/^https?:\/\//.test(u) ? u : `https://${u}`).replace(/\/$/, '')),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().default(8000),
  AI_SERVICE_KEY: z.string().default(''),
  COOKIE_SECURE: z.enum(['true', 'false']).default('true'),
  // "none" is needed when the frontend and API are on different sites, for example GitHub Pages and Render.
  COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).optional(),
  // Sign-in, sign-up and password reset attempts allowed per IP address every 15 minutes.
  AUTH_RATE_LIMIT: z.coerce.number().int().min(1).max(100000).default(30),
  // All other API requests allowed per IP address every 15 minutes.
  API_RATE_LIMIT: z.coerce.number().int().min(1).max(1000000).default(3000),
  // How many proxies sit in front of the API (nginx, Render). 0 means requests arrive directly, so a
  // client cannot dodge the rate limit by sending its own X-Forwarded-For header.
  // A refresh token that was rotated in the last few seconds is accepted once more instead of being
  // treated as stolen. This covers two tabs refreshing at once, or a page left before the new cookie
  // arrived. 0 turns the allowance off.
  REFRESH_REUSE_GRACE_SECONDS: z.coerce.number().int().min(0).max(60).default(10),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  // Failed sign-ins for one email before that email is locked for a while (the lock doubles each time).
  LOGIN_LOCK_THRESHOLD: z.coerce.number().int().min(3).max(50).default(5),
  // How often a signed-in request re-checks that the account still exists and was not signed out everywhere.
  SESSION_CHECK_SECONDS: z.coerce.number().int().min(0).max(300).default(30),
  // Demo accounts. The shared one is for the presenter; sandboxes are made by the "Try the demo" button.
  DEMO_EMAIL: z.string().trim().toLowerCase().email().default('demo@gutgenome.local'),
  DEMO_PASSWORD: optional(z.string().min(8, 'DEMO_PASSWORD must be at least 8 characters')),
  DEMO_AUTO_SEED: z.enum(['true', 'false']).default('false'),
  DEMO_RESET_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  DEMO_SANDBOX: z.enum(['on', 'off']).default('on'),
  DEMO_SANDBOX_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  DEMO_SANDBOX_MAX: z.coerce.number().int().min(1).max(5000).default(100),
  // Sandboxes one IP address may start per hour.
  DEMO_RATE_LIMIT: z.coerce.number().int().min(1).max(10000).default(5),
  // Optional mail server for password reset links, for example smtps://user:pass@smtp.example.com:465
  SMTP_URL: optional(z.string().url()),
  MAIL_FROM: z.string().default('GutGenome <no-reply@gutgenome.local>'),
  // Public address of the web app, used in emailed links. Defaults to the first CLIENT_ORIGIN.
  APP_URL: optional(z.string().url()),
}).superRefine((v, ctx) => {
  if (v.NODE_ENV === 'production' && v.JWT_ACCESS_SECRET.length < 32) {
    ctx.addIssue({ code: 'custom', path: ['JWT_ACCESS_SECRET'], message: 'Use at least 32 random characters in production' });
  }
  if (v.DEMO_AUTO_SEED === 'true' && !v.DEMO_PASSWORD) {
    ctx.addIssue({ code: 'custom', path: ['DEMO_PASSWORD'], message: 'Set DEMO_PASSWORD when DEMO_AUTO_SEED is true' });
  }
  if (v.COOKIE_SAMESITE === 'none' && v.COOKIE_SECURE === 'false') {
    ctx.addIssue({ code: 'custom', path: ['COOKIE_SAMESITE'], message: 'SameSite=None cookies must also be Secure' });
  }
});

// In tests we supply a throwaway secret so the suite runs without a .env file.
if (process.env.NODE_ENV === 'test' && !process.env.JWT_ACCESS_SECRET) {
  process.env.JWT_ACCESS_SECRET = 'test-only-secret-not-for-real-use';
}

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
