import mongoose, { Schema } from 'mongoose';

// Failed sign-ins per email address, kept in the database so a restart or a second server instance
// does not reset the count. The key is a hash of the email, so the collection holds no addresses.
const loginThrottleSchema = new Schema(
  {
    _id: { type: String },
    failures: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);
const useTtl = process.env.GG_SKIP_TTL_INDEX !== '1';
if (useTtl) loginThrottleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Hit counters for the sign-in, sign-up, password reset, contact and demo limits.
const rateLimitSchema = new Schema(
  {
    _id: { type: String },
    hits: { type: Number, default: 0 },
    resetAt: { type: Date, required: true },
  },
  { versionKey: false },
);
if (useTtl) rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 60 });

export const LoginThrottle = mongoose.model('LoginThrottle', loginThrottleSchema);
export const RateLimitHit = mongoose.model('RateLimitHit', rateLimitSchema);
