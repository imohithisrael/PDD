import { createApp } from './app.js';
import { connectDb } from './config/db.js';
import { env } from './config/env.js';
import { startDemoJobs } from './services/demo.js';

async function main() {
  await connectDb();
  const app = createApp();
  app.listen(env.PORT, () => console.log(`GutGenome API listening on port ${env.PORT}`));
  startDemoJobs();
}

main().catch((err) => {
  console.error('Failed to start the API:', err.message);
  process.exit(1);
});
