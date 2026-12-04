import { desc, eq } from 'drizzle-orm';
import cron from 'node-cron';
import type { Database } from '../db/index.js';
import { backupSnapshots, ownerAuth, projects } from '../db/schema.js';
import type { GitHubAppClient } from '../lib/github.js';
import type { SyncWorker } from './sync.js';

export class RepoPoller {
  private task: cron.ScheduledTask | null = null;

  constructor(
    private readonly db: Database,
    private readonly github: GitHubAppClient,
    private readonly worker: SyncWorker
  ) {}

  public start(): void {
    this.task = cron.schedule('0 */6 * * *', () => {
      void this.pollAll();
    });
  }

  public stop(): void {
    this.task?.stop();
    this.task = null;
  }

  public async pollAll(): Promise<void> {
    const [owner] = await this.db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    if (!owner?.githubInstallationId) return;

    const allProjects = await this.db.select().from(projects);
    for (const project of allProjects) {
      try {
        const info = await this.github.listRepoBranches(owner.githubInstallationId, project.githubFullName);
        const [latest] = await this.db
          .select()
          .from(backupSnapshots)
          .where(eq(backupSnapshots.projectId, project.id))
          .orderBy(desc(backupSnapshots.createdAt))
          .limit(1);

        const lastRefs = latest?.branchRefs ?? {};
        const needsSync = project.trackedBranches.some((branch) => {
          const remoteSha = info.heads[branch];
          return remoteSha && remoteSha !== lastRefs[branch];
        });

        if (needsSync) {
          this.worker.enqueue(project.id, 'poll');
        }

        if (info.rateLimitRemaining !== null && info.rateLimitRemaining < 50) {
          const waitMs = (info.retryAfterSeconds ?? 5) * 1000;
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      } catch (err) {
        console.error(`[poller] Failed checking ${project.githubFullName}:`, err);
      }
    }
  }
}
