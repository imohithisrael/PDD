import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Response } from 'express';
import { env, isProd } from '../config/env.js';
import { signAccessToken } from '../middleware/auth.js';
import { PasswordReset, RefreshToken } from '../models/AuthTokens.js';
import { UserPreference } from '../models/Intelligence.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/http.js';
import { securityEvent } from '../utils/securityLog.js';
import { clientHash, revokeAllSessions } from './sessionGuard.js';

export const COOKIE_NAME = 'gg_refresh';
const COOKIE_PATH = '/api/v1/auth';
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
// bcrypt cost 12 in real use. Tests use 4 so the suite stays fast.
const COST = env.NODE_ENV === 'test' ? 4 : 12;

export const hashPassword = (pw: string) => bcrypt.hash(pw, COST);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

// Used when the email is not registered, so a failed sign-in takes the same time either way and
// response timing does not reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-placeholder', COST);
export async function verifyLogin(pw: string, hash: string | undefined) {
  const match = await bcrypt.compare(pw, hash ?? DUMMY_HASH);
  return Boolean(hash) && match;
}

function cookieOptions() {
  return {
    httpOnly: true,
    // Secure cookies only travel over https. COOKIE_SECURE=false allows a local production test over http.
    secure: isProd && env.COOKIE_SECURE === 'true',
    sameSite: env.COOKIE_SAMESITE ?? (isProd ? 'strict' : 'lax'),
    path: COOKIE_PATH,
    maxAge: env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  };
}

export async function issueSession(res: Response, userId: string, userAgent?: string) {
  const raw = crypto.randomBytes(48).toString('base64url');
  await RefreshToken.create({
    userId,
    tokenHash: sha256(raw),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
    clientHash: clientHash(userAgent),
  });
  res.cookie(COOKIE_NAME, raw, cookieOptions());
  return signAccessToken(userId);
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });
}

// Refresh tokens rotate on every use. If a token that was already used shows up again, someone may
// have copied it, so every session for that user is revoked. The one exception is a token that was
// rotated a few seconds ago (REFRESH_REUSE_GRACE_SECONDS) by the same browser: that is almost always
// two tabs refreshing together, so it gets a fresh session instead. A copied token replayed from a
// different browser inside that window does not get the allowance.
export async function rotateRefresh(raw: string | undefined, res: Response, userAgent?: string) {
  if (!raw) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue');
  const record = await RefreshToken.findOne({ tokenHash: sha256(raw) });
  if (!record || record.expiresAt < new Date()) {
    clearSessionCookie(res);
    throw new ApiError(401, 'UNAUTHENTICATED', 'Your session expired. Sign in again');
  }
  if (record.revokedAt) {
    const graceMs = env.REFRESH_REUSE_GRACE_SECONDS * 1000;
    const sameClient = !record.clientHash || record.clientHash === clientHash(userAgent);
    if (record.replacedAt && sameClient && Date.now() - record.replacedAt.getTime() < graceMs) {
      return { userId: String(record.userId), accessToken: await issueSession(res, String(record.userId), userAgent) };
    }
    await revokeAllSessions(String(record.userId), 'refresh-token-reuse');
    securityEvent('auth.reuse_detected', { userId: String(record.userId) });
    clearSessionCookie(res);
    throw new ApiError(401, 'SESSION_REVOKED', 'Your session was ended. Sign in again');
  }
  record.revokedAt = new Date();
  record.replacedAt = record.revokedAt;
  await record.save();
  return { userId: String(record.userId), accessToken: await issueSession(res, String(record.userId), userAgent) };
}

export async function revokeRefresh(raw: string | undefined) {
  if (!raw) return;
  await RefreshToken.updateOne({ tokenHash: sha256(raw), revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
}

export async function registerUser(input: { name: string; email: string; password: string }) {
  if (await User.exists({ email: input.email })) throw new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  const user = await User.create({ name: input.name, email: input.email, passwordHash: await hashPassword(input.password) });
  await UserPreference.create({ userId: user._id });
  return user;
}

export async function createResetToken(email: string) {
  const user = await User.findOne({ email });
  // Unknown emails and demo accounts get no token. The caller answers with the same message either
  // way, so emails cannot be probed and nobody can take over the shared demo login.
  if (!user || user.isDemo) return null;
  const raw = crypto.randomBytes(32).toString('base64url');
  await PasswordReset.create({ userId: user._id, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + 30 * 60 * 1000) });
  return raw;
}

export async function resetPassword(raw: string, newPassword: string) {
  const record = await PasswordReset.findOne({ tokenHash: sha256(raw), usedAt: { $exists: false } });
  if (!record || record.expiresAt < new Date()) throw new ApiError(400, 'INVALID_RESET_TOKEN', 'This reset link is invalid or has expired');
  await User.updateOne({ _id: record.userId }, { $set: { passwordHash: await hashPassword(newPassword) } });
  record.usedAt = new Date();
  await record.save();
  await revokeAllSessions(String(record.userId), 'password-reset');
}
