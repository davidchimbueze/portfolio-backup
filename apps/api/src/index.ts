import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { db } from './db/index.js';
import { GitHubAppClient } from './lib/github.js';
import { StorageClient } from './lib/s3.js';
import { registerAdminRoutes } from './routes/admin.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerWebhookRoutes } from './routes/webhooks.js';
import { RepoPoller } from './worker/poller.js';
import { SyncWorker } from './worker/sync.js';

async function start(): Promise<void> {
  const app = Fastify({ logger: true });

  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  const storage = new StorageClient();
  const github = new GitHubAppClient();
  const worker = new SyncWorker(db, storage, github);
  const poller = new RepoPoller(db, github, worker);

  await worker.recoverStaleOnStartup();

  app.get('/health', async () => ({ ok: true }));

  await registerAuthRoutes(app, db);
  await registerAdminRoutes(app, db, storage, github, worker);
  await registerWebhookRoutes(app, db, worker);

  poller.start();

  const port = Number(process.env.PORT ?? 4000);
  await app.listen({ port, host: '0.0.0.0' });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
