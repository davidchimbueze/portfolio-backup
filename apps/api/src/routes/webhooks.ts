import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../db/index.js';
import { projects } from '../db/schema.js';
import { verifyGitHubWebhookSignature } from '../lib/crypto.js';
import type { SyncWorker } from '../worker/sync.js';

interface GitHubPushPayload {
  ref?: string;
  deleted?: boolean;
  after?: string;
  repository?: {
    id?: number;
  };
}

export async function registerWebhookRoutes(
  app: FastifyInstance,
  db: Database,
  worker: SyncWorker
): Promise<void> {
  await app.register(async (scoped) => {
    scoped.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) => {
      done(null, body);
    });

    scoped.post('/api/webhooks/github', async (request, reply) => {
      const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET ?? '';
      const rawBody = request.body as Buffer;
      const signature = request.headers['x-hub-signature-256'] as string | undefined;

      if (!verifyGitHubWebhookSignature(rawBody, signature, webhookSecret)) {
        return reply.code(401).send({ error: 'Invalid webhook signature' });
      }

      const eventType = request.headers['x-github-event'];
      if (eventType !== 'push') {
        return reply.code(202).send({ accepted: false });
      }

      const payload = JSON.parse(rawBody.toString('utf8')) as GitHubPushPayload;
      if (payload.deleted || payload.after === '0'.repeat(40) || payload.after === '0'.repeat(64)) {
        return reply.code(202).send({ accepted: false });
      }

      const repoId = payload.repository?.id;
      const ref = payload.ref ?? '';
      if (!repoId || !ref.startsWith('refs/heads/')) {
        return reply.code(202).send({ accepted: false });
      }

      const branchName = ref.slice('refs/heads/'.length);
      const [project] = await db.select().from(projects).where(eq(projects.githubRepoId, repoId));
      if (!project || !project.trackedBranches.includes(branchName)) {
        return reply.code(202).send({ accepted: false });
      }

      worker.enqueue(project.id, 'webhook');
      return reply.code(202).send({ accepted: true });
    });
  });
}
