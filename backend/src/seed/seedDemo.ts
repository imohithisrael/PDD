/**
 * Creates (or resets) the SYNTHETIC shared demo account used for college evaluation.
 *
 *   DEMO_PASSWORD=<pick a password> npm run seed:demo
 *
 * - The demo user is marked isDemo, and every page and report says the data is synthetic.
 * - Only the demo account is touched. If a real (non-demo) user owns the demo email, the script stops.
 * - The password comes from DEMO_PASSWORD. There is no built-in password, and the script refuses to run
 *   in production unless ALLOW_DEMO_SEED=yes is also set. (On a server, DEMO_AUTO_SEED=true does the
 *   same job automatically and keeps the dates current; see services/demo.ts.)
 * - Running it again wipes and recreates the demo records, so it doubles as the reset procedure.
 */
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { env } from '../config/env.js';
import { seedSharedDemo } from '../services/demo.js';

export const DEMO_EMAIL = env.DEMO_EMAIL;
export const seedDemo = seedSharedDemo;

async function main() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 8) throw new Error('Set DEMO_PASSWORD (8+ characters) before running the demo seed.');
  if (env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'yes') throw new Error('Refusing to seed demo data in production. Set ALLOW_DEMO_SEED=yes if you really mean it.');
  await connectDb();
  const result = await seedSharedDemo(password);
  console.log(`Demo account ready: ${result.email} (${result.meals} meals, ${result.symptoms} symptoms, all synthetic).`);
  await mongoose.disconnect();
}

if (process.argv[1]?.includes('seedDemo')) {
  main().catch(async (err) => {
    console.error(err.message);
    await mongoose.disconnect();
    process.exit(1);
  });
}
