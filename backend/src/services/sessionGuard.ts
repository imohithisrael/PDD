import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { RefreshToken } from '../models/AuthTokens.js';
import { LoginThrottle } from '../models/Security.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/http.js';
import { securityEvent } from '../utils/securityLog.js';

// ---------------------------------------------------------------------------------------------
// Access-token check against the account.
//
// Access tokens are short-lived JWTs, so on their own they stay valid until they expire even after
// the account is deleted or the user signs out everywhere. Each signed-in request therefore checks
// the account: it must still exist, and the token must be newer than tokensValidAfter. The result is
// cached for SESSION_CHECK_SECONDS per user so this costs one small read per user every half minute.
// ---------------------------------------------------------------------------------------------
type Entry = { exists: boolean; validAfter: number; demoExpiresAt: number; at: number };
const cache = new Map<string, Entry>();
const MAX_CACHE = 5000;

async function lookup(userId: string): Promise<Entry> {
  const now = Date.now();
  const hit = cache.get(userId);
  if (hit && now - hit.at < env.SESSION_CHECK_SECONDS * 1000) return hit;
  const user = await User.findById(userId).select('tokensValidAfter demoExpiresAt').lean();
  const entry = {
    exists: Boolean(user),
    validAfter: user?.tokensValidAfter ? user.tokensValidAfter.getTime() : 0,
    demoExpiresAt: user?.demoExpiresAt ? user.demoExpiresAt.getTime() : 0,
    at: now,
  };
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(userId, entry);
  return entry;
}

export async function assertSessionValid(userId: string, issuedAtSeconds: number | undefined) {
  const entry = await lookup(userId);
  if (!entry.exists) throw new ApiError(401, 'UNAUTHENTICATED', 'This account no longer exists');
  if (entry.demoExpiresAt && entry.demoExpiresAt <= Date.now()) throw new ApiError(401, 'DEMO_EXPIRED', 'This demo has ended. Start a new one from the home page');
  if (entry.validAfter && (issuedAtSeconds ?? 0) * 1000 <= entry.validAfter) throw new ApiError(401, 'SESSION_REVOKED', 'You were signed out. Sign in again');
}

export function forgetSession(userId: string) {
  cache.delete(userId);
}

// Ends every session of a user: refresh tokens are revoked and access tokens issued so far stop working.
export async function revokeAllSessions(userId: string, reason: string) {
  const now = new Date();
  await Promise.all([
    RefreshToken.updateMany({ userId, revokedAt: { $exists: false } }, { $set: { revokedAt: now } }),
    User.updateOne({ _id: userId }, { $set: { tokensValidAfter: now } }),
  ]);
  forgetSession(userId);
  securityEvent('auth.sessions_revoked', { userId, reason });
}

// ---------------------------------------------------------------------------------------------
// Per-account sign-in lockout.
//
// The per-address limit stops one machine from guessing, but someone with many addresses could keep
// guessing one account. After LOGIN_LOCK_THRESHOLD failures for the same email, that email is locked
// for one minute, then two, four and so on up to fifteen. Unknown emails are counted the same way, so
// the lock does not reveal which emails have accounts. A successful sign-in clears the count.
// ---------------------------------------------------------------------------------------------
const MAX_LOCK_MS = 15 * 60 * 1000;
const FORGET_AFTER_MS = 60 * 60 * 1000;
const keyFor = (email: string) => crypto.createHash('sha256').update(`login:${email.trim().toLowerCase()}`).digest('hex');

export async function assertNotLocked(email: string) {
  const doc = await LoginThrottle.findById(keyFor(email)).lean();
  if (doc?.lockedUntil && doc.lockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((doc.lockedUntil.getTime() - Date.now()) / 60000));
    throw new ApiError(429, 'ACCOUNT_LOCKED', `Too many failed sign-ins for this email. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}, or reset the password`);
  }
}

export async function recordLoginFailure(email: string) {
  const now = Date.now();
  const doc = await LoginThrottle.findOneAndUpdate(
    { _id: keyFor(email) },
    { $inc: { failures: 1 }, $set: { expiresAt: new Date(now + FORGET_AFTER_MS) } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  const over = (doc?.failures ?? 0) - env.LOGIN_LOCK_THRESHOLD;
  if (over >= 0) {
    const lockMs = Math.min(MAX_LOCK_MS, 60 * 1000 * 2 ** over);
    await LoginThrottle.updateOne({ _id: keyFor(email) }, { $set: { lockedUntil: new Date(now + lockMs), expiresAt: new Date(now + lockMs + FORGET_AFTER_MS) } });
    securityEvent('auth.account_locked', { failures: doc?.failures, lockSeconds: lockMs / 1000 });
  }
}

export async function clearLoginFailures(email: string) {
  await LoginThrottle.deleteOne({ _id: keyFor(email) });
}

// Short hash of the User-Agent, stored with each refresh token (see rotateRefresh).
export const clientHash = (userAgent: string | undefined) => crypto.createHash('sha256').update(userAgent ?? '').digest('hex').slice(0, 16);
