import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { UserPreference } from '../models/Intelligence.js';
import { User } from '../models/User.js';
import { checkPassword } from '../services/auth.js';
import { deleteAccountCompletely } from '../services/accountData.js';
import { bodyStats } from '../services/body.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { deleteAccountSchema, preferencesSchema, profileSchema } from '../validators/index.js';
import { publicUser } from './auth.js';
import { securityEvent } from '../utils/securityLog.js';

// Turns { a: { b: 1 } } into { 'a.b': 1 } so a partial update does not wipe sibling fields.
// A null value removes that field instead of storing null.
function toUpdate(obj: Record<string, any>) {
  const set: Record<string, any> = {};
  const unset: Record<string, 1> = {};
  const walk = (o: Record<string, any>, prefix: string) => {
    for (const [k, v] of Object.entries(o)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v === null) unset[key] = 1;
      else if (typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) walk(v, key);
      else set[key] = v;
    }
  };
  walk(obj, '');
  return { ...(Object.keys(set).length && { $set: set }), ...(Object.keys(unset).length && { $unset: unset }) };
}

export { OWNED_MODELS } from '../services/accountData.js';

export function userRoutes() {
  const r = Router();
  r.use(requireAuth);

  r.get('/profile', asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).lean();
    if (!user) throw new ApiError(404, 'NOT_FOUND', 'Account not found');
    const preferences = await UserPreference.findOne({ userId: req.userId }).lean();
    ok(res, 'Profile loaded', { user: publicUser(user), preferences, bodyStats: bodyStats(user) });
  }));

  r.put('/profile', validateBody(profileSchema), asyncHandler(async (req, res) => {
    const update = toUpdate(req.body);
    if (!Object.keys(update).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Nothing to update');
    await User.updateOne({ _id: req.userId }, update, { runValidators: true });
    const user = await User.findById(req.userId).lean();
    ok(res, 'Profile updated', { ...publicUser(user), bodyStats: bodyStats(user) });
  }));

  r.put('/preferences', validateBody(preferencesSchema), asyncHandler(async (req, res) => {
    const update = toUpdate(req.body);
    if (!Object.keys(update).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Nothing to update');
    await UserPreference.updateOne({ userId: req.userId }, update, { upsert: true, runValidators: true });
    const prefs = await UserPreference.findOne({ userId: req.userId }).lean();
    ok(res, 'Preferences updated', prefs);
  }));

  // Deleting an account removes every record the user owns. Requires the password again, except for a
  // demo sandbox, whose visitor never had a password. The shared demo login cannot be deleted.
  r.delete('/account', asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId).select('+passwordHash');
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Account not found');
    if (user.demoKind === 'shared') throw new ApiError(403, 'DEMO_LOCKED', 'The shared demo account cannot be deleted. It resets itself every day');
    if (user.demoKind !== 'sandbox') {
      const parsed = deleteAccountSchema.safeParse(req.body ?? {});
      if (!parsed.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Enter your password to confirm', parsed.error.flatten().fieldErrors);
      if (!(await checkPassword(parsed.data.password, user.passwordHash))) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Password is incorrect');
    }
    await deleteAccountCompletely(user._id);
    securityEvent('account.deleted', { userId: String(user._id), demo: user.demoKind ?? null });
    res.clearCookie('gg_refresh', { path: '/api/v1/auth' });
    ok(res, 'Account and all records deleted');
  }));

  return r;
}
