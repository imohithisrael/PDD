import { Router, type RequestHandler } from 'express';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { UserPreference } from '../models/Intelligence.js';
import { User } from '../models/User.js';
import {
  COOKIE_NAME, clearSessionCookie, createResetToken, issueSession, registerUser, resetPassword, revokeRefresh, rotateRefresh, verifyLogin,
} from '../services/auth.js';
import { createSandbox } from '../services/demo.js';
import { assertNotLocked, clearLoginFailures, recordLoginFailure, revokeAllSessions } from '../services/sessionGuard.js';
import { sendMail } from '../utils/mailer.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { forgotSchema, loginSchema, registerSchema, resetSchema } from '../validators/index.js';
import { emailRef, securityEvent } from '../utils/securityLog.js';

export const publicUser = (u: any) => ({
  id: String(u._id), name: u.name, email: u.email, age: u.age, body: u.body, preferences: u.preferences,
  dietaryProfile: u.dietaryProfile, settings: u.settings, isDemo: Boolean(u.isDemo),
  demoKind: u.demoKind ?? null, demoExpiresAt: u.demoExpiresAt ?? null,
});

const appUrl = () => (env.APP_URL ?? env.CLIENT_ORIGIN.split(',')[0].trim()).replace(/\/$/, '');

export function authRoutes(authLimiter: RequestHandler, demoLimiter: RequestHandler) {
  const r = Router();

  r.post('/register', authLimiter, validateBody(registerSchema), asyncHandler(async (req, res) => {
    const user = await registerUser(req.body);
    const accessToken = await issueSession(res, String(user._id), req.get('user-agent'));
    ok(res, 'Account created', { accessToken, user: publicUser(user) }, 201);
  }));

  r.post('/login', authLimiter, validateBody(loginSchema), asyncHandler(async (req, res) => {
    await assertNotLocked(req.body.email);
    const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
    // Same message for unknown email and wrong password so accounts cannot be probed.
    if (!(await verifyLogin(req.body.password, user?.passwordHash)) || !user) {
      securityEvent('auth.login_failed', { emailRef: emailRef(req.body.email), knownEmail: Boolean(user), ip: req.ip });
      await recordLoginFailure(req.body.email);
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
    if (user.demoKind === 'sandbox') throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    await clearLoginFailures(req.body.email);
    const accessToken = await issueSession(res, String(user._id), req.get('user-agent'));
    ok(res, 'Signed in', { accessToken, user: publicUser(user) });
  }));

  r.post('/refresh', asyncHandler(async (req, res) => {
    const { accessToken } = await rotateRefresh(req.cookies?.[COOKIE_NAME], res, req.get('user-agent'));
    ok(res, 'Session refreshed', { accessToken });
  }));

  r.post('/logout', asyncHandler(async (req, res) => {
    await revokeRefresh(req.cookies?.[COOKIE_NAME]);
    clearSessionCookie(res);
    ok(res, 'Signed out');
  }));

  r.post('/forgot-password', authLimiter, validateBody(forgotSchema), asyncHandler(async (req, res) => {
    const token = await createResetToken(req.body.email);
    if (token) {
      const link = `${appUrl()}/reset-password?token=${token}`;
      // Sent when SMTP_URL is set; otherwise printed to the console in development only.
      await sendMail(req.body.email, 'Reset your GutGenome password', `Someone asked to reset the password for this GutGenome account.\n\nOpen this link within 30 minutes to choose a new password:\n${link}\n\nIf it was not you, ignore this email. Your password stays the same.`)
        .catch((err) => securityEvent('mail.failed', { reason: String(err?.code ?? err?.message ?? 'unknown').slice(0, 80) }));
    }
    ok(res, 'If that email has an account, a reset link has been sent', env.NODE_ENV === 'test' && token ? { testToken: token } : {});
  }));

  r.post('/reset-password', authLimiter, validateBody(resetSchema), asyncHandler(async (req, res) => {
    await resetPassword(req.body.token, req.body.password);
    ok(res, 'Password updated. Sign in with your new password');
  }));

  // Signs this account out on every device: refresh tokens are revoked and access tokens stop working.
  r.post('/logout-all', requireAuth, asyncHandler(async (req, res) => {
    await revokeAllSessions(req.userId!, 'user-request');
    clearSessionCookie(res);
    ok(res, 'Signed out on every device');
  }));

  // "Try the demo": a private copy of the demo data for this visitor, deleted after DEMO_SANDBOX_HOURS.
  r.post('/demo', demoLimiter, asyncHandler(async (req, res) => {
    const user = await createSandbox();
    const accessToken = await issueSession(res, String(user._id), req.get('user-agent'));
    securityEvent('demo.sandbox_created', { userId: String(user._id), ip: req.ip });
    ok(res, 'Demo ready', { accessToken, user: publicUser(user) }, 201);
  }));

  r.get('/me', requireAuth, asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).lean();
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Account no longer exists');
    const prefs = await UserPreference.findOne({ userId: req.userId }).lean();
    ok(res, 'Profile loaded', { user: publicUser(user), preferences: prefs });
  }));

  return r;
}
