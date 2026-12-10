import type { IncrementResponse, Options, Store } from 'express-rate-limit';
import { RateLimitHit } from '../models/Security.js';

// Rate-limit counters stored in MongoDB, so the sign-in, sign-up, reset, contact and demo limits hold
// across restarts and across more than one API instance. The general request limit stays in memory
// on purpose: it runs on every request and a database write each time would slow the whole API.
export class MongoRateLimitStore implements Store {
  windowMs = 15 * 60 * 1000;
  localKeys = false;
  constructor(public prefix: string) {}

  init(options: Options) {
    this.windowMs = options.windowMs;
  }

  private id(key: string) {
    return `${this.prefix}:${key}`;
  }

  async get(key: string) {
    const doc = await RateLimitHit.findById(this.id(key)).lean();
    if (!doc || doc.resetAt <= new Date()) return undefined;
    return { totalHits: doc.hits, resetTime: doc.resetAt };
  }

  async increment(key: string): Promise<IncrementResponse> {
    const now = new Date();
    const _id = this.id(key);
    // Count inside the current window; if there is none, start a new one.
    let doc = await RateLimitHit.findOneAndUpdate({ _id, resetAt: { $gt: now } }, { $inc: { hits: 1 } }, { returnDocument: 'after' }).lean();
    if (!doc) {
      doc = await RateLimitHit.findOneAndUpdate(
        { _id },
        { $set: { hits: 1, resetAt: new Date(now.getTime() + this.windowMs) } },
        { upsert: true, returnDocument: 'after' },
      ).lean();
    }
    return { totalHits: doc!.hits, resetTime: doc!.resetAt };
  }

  async decrement(key: string) {
    await RateLimitHit.updateOne({ _id: this.id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key: string) {
    await RateLimitHit.deleteOne({ _id: this.id(key) });
  }
}
