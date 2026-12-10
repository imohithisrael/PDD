import mongoose, { Schema } from 'mongoose';

// MongoDB deletes expired token documents by itself through a TTL index. Some Mongo-compatible servers
// used for testing do not support TTL indexes, so the index can be skipped with GG_SKIP_TTL_INDEX=1.
// Expiry is also checked in code, so skipping the index never lets an expired token work.
const useTtl = process.env.GG_SKIP_TTL_INDEX !== '1';

// Only hashes are stored, so a database leak does not expose usable tokens.
const refreshSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    replacedAt: { type: Date }, // set when the token was swapped for a new one (rotation), not on sign-out
    clientHash: { type: String }, // hash of the browser's User-Agent; the reuse allowance only applies to the same browser
  },
  { timestamps: true },
);
if (useTtl) refreshSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const resetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true },
);
if (useTtl) resetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = mongoose.model('RefreshToken', refreshSchema);
export const PasswordReset = mongoose.model('PasswordReset', resetSchema);
