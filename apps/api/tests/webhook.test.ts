import crypto from 'node:crypto';
import Fastify from 'fastify';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerWebhookRoutes } from '../src/routes/webhooks.js';
import type { SyncWorker } from '../src/worker/sync.js';

describe('POST /api/webhooks/github', () => {
  const secret = 'webhook-test-secret';

  beforeEach(() => {
    process.env.GITHUB_WEBHOOK_SECRET = secret;
  });

  function sign(body: string): string {
    return 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
  }

  it('rejects invalid signatures with 401', async () => {
    const app = Fastify();
    const enqueue = vi.fn();
    await registerWebhookRoutes(app, {} as never, { enqueue } as unknown as SyncWorker);

    const payload = JSON.stringify({ ref: 'refs/heads/main', repository: { id: 123 } });
    const res = await app.inject({
      method: 'POST',
      url: '/api/webhooks/github',
      headers: {
        'content-type': 'application/json',
        'x-github-event': 'push',
        'x-hub-signature-256': 'sha256=deadbeef',
      },
      payload,
    });

    expect(res.statusCode).toBe(401);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('enqueues tracked branch pushes and ignores untracked or deleted branches', async () => {
    const app = Fastify();
    const enqueue = vi.fn();
    const mockDb = {
      select: () => ({
        from: () => ({
          where: async () => [{ id: 'proj-1', githubRepoId: 123, trackedBranches: ['main'] }],
        }),
      }),
    } as never;

    await registerWebhookRoutes(app, mockDb, { enqueue } as unknown as SyncWorker);

    // Tracked branch
    const trackedPayload = JSON.stringify({
      ref: 'refs/heads/main',
      after: 'a'.repeat(40),
      repository: { id: 123 },
    });
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/webhooks/github',
      headers: {
        'content-type': 'application/json',
        'x-github-event': 'push',
        'x-hub-signature-256': sign(trackedPayload),
      },
      payload: trackedPayload,
    });
    expect(res1.statusCode).toBe(202);
    expect(res1.json()).toEqual({ accepted: true });
    expect(enqueue).toHaveBeenCalledWith('proj-1', 'webhook');

    // Untracked branch
    const untrackedPayload = JSON.stringify({
      ref: 'refs/heads/feature',
      after: 'b'.repeat(40),
      repository: { id: 123 },
    });
    const res2 = await app.inject({
      method: 'POST',
      url: '/api/webhooks/github',
      headers: {
        'content-type': 'application/json',
        'x-github-event': 'push',
        'x-hub-signature-256': sign(untrackedPayload),
      },
      payload: untrackedPayload,
    });
    expect(res2.statusCode).toBe(202);
    expect(res2.json()).toEqual({ accepted: false });

    // Deleted branch (0000...)
    const deletedPayload = JSON.stringify({
      ref: 'refs/heads/main',
      deleted: true,
      after: '0'.repeat(40),
      repository: { id: 123 },
    });
    const res3 = await app.inject({
      method: 'POST',
      url: '/api/webhooks/github',
      headers: {
        'content-type': 'application/json',
        'x-github-event': 'push',
        'x-hub-signature-256': sign(deletedPayload),
      },
      payload: deletedPayload,
    });
    expect(res3.statusCode).toBe(202);
    expect(res3.json()).toEqual({ accepted: false });
    expect(enqueue).toHaveBeenCalledTimes(1);
  });
});
