import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { SyncTriggerSource } from '@portfolio/shared';
import type { Database } from '../db/index.js';
import { backupSnapshots, ownerAuth, projects, snapshotRefs } from '../db/schema.js';
import { sendBackupFailureAlert } from '../lib/alerts.js';
import type { GitHubAppClient } from '../lib/github.js';
import type { StorageClient } from '../lib/s3.js';
import { computeContentHash, trackedBranchRefs } from '../lib/snapshot-hash.js';
import { bundleFilename } from '../lib/snapshot-filename.js';
import { pruneDuplicateSnapshots, pruneStaleFailures } from '../lib/snapshot-maintenance.js';

const execFileAsync = promisify(execFile);
const DEFAULT_MAX_REPO_SIZE_BYTES = 524_288_000; // 500 MB
const GIT_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

export function redactToken(text: string, token: string): string {
  if (!token) return text;
  return text.split(token).join('[REDACTED]');
}

export class SyncWorker {
  private readonly queue: Array<{ projectId: string; triggerSource: SyncTriggerSource }> = [];
  private readonly queuedProjectIds = new Set<string>();
  private running = false;
  private readonly maxRepoSizeBytes: number;

  constructor(
    private readonly db: Database,
    private readonly storage: StorageClient,
    private readonly github: GitHubAppClient,
    maxRepoSizeBytes?: number
  ) {
    this.maxRepoSizeBytes =
      maxRepoSizeBytes ?? Number(process.env.MAX_REPO_SIZE_BYTES ?? DEFAULT_MAX_REPO_SIZE_BYTES);
  }

  public async recoverStaleOnStartup(): Promise<void> {
    await this.db
      .update(backupSnapshots)
      .set({
        status: 'failed',
        errorMessage: 'Interrupted by container restart',
      })
      .where(eq(backupSnapshots.status, 'pending'));

    const tmpEntries = await fs.readdir('/tmp').catch(() => []);
    for (const entry of tmpEntries) {
      if (entry.startsWith('sync-')) {
        await fs.rm(path.join('/tmp', entry), { recursive: true, force: true });
      }
    }
  }

  public enqueue(projectId: string, triggerSource: SyncTriggerSource): void {
    if (this.queuedProjectIds.has(projectId)) {
      return;
    }
    this.queuedProjectIds.add(projectId);
    this.queue.push({ projectId, triggerSource });
    void this.drain();
  }

  /** Snapshot of in-process queue state for the admin console. */
  public getQueueState(): {
    running: boolean;
    queued: Array<{ position: number; projectId: string; triggerSource: SyncTriggerSource }>;
  } {
    return {
      running: this.running,
      queued: this.queue.map((job, index) => ({
        position: index + 1,
        projectId: job.projectId,
        triggerSource: job.triggerSource,
      })),
    };
  }

  /**
   * Removes a queued job. A job that already started cannot be cancelled —
   * the caller gets `false` so the API can return a precise 404/409.
   */
  public cancel(projectId: string): boolean {
    const index = this.queue.findIndex((job) => job.projectId === projectId);
    if (index === -1) {
      return false;
    }
    this.queue.splice(index, 1);
    this.queuedProjectIds.delete(projectId);
    return true;
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length > 0) {
        const next = this.queue.shift()!;
        this.queuedProjectIds.delete(next.projectId);
        await this.processJob(next.projectId, next.triggerSource);
      }
    } finally {
      this.running = false;
    }
  }

  public async processJob(projectId: string, triggerSource: SyncTriggerSource): Promise<void> {
    const [project] = await this.db.select().from(projects).where(eq(projects.id, projectId));
    if (!project) return;

    const [latestCompleted] = await this.db
      .select()
      .from(backupSnapshots)
      .where(
        and(
          eq(backupSnapshots.projectId, projectId),
          eq(backupSnapshots.status, 'completed')
        )
      )
      .orderBy(desc(backupSnapshots.createdAt))
      .limit(1);

    const latestHash = latestCompleted
      ? latestCompleted.contentHash ?? computeContentHash(latestCompleted.branchRefs)
      : null;

    const [owner] = await this.db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));

    // Cheap pre-flight: webhook, manual, and refresh triggers all land here.
    // If the tracked heads match the newest stored backup, there is nothing to
    // download, bundle, or upload.
    let preflightRefs: Record<string, string> = {};
    let preflightOk = false;
    if (owner?.githubInstallationId) {
      try {
        const info = await this.github.listRepoBranches(
          owner.githubInstallationId,
          project.githubFullName
        );
        preflightRefs = trackedBranchRefs(info.heads, project.trackedBranches);
        preflightOk = true;
      } catch {
        // Fall through to a full sync, which records the real failure.
      }
    }

    const hasPreflightRefs = preflightOk && Object.keys(preflightRefs).length > 0;

    if (latestHash && hasPreflightRefs && computeContentHash(preflightRefs) === latestHash) {
      console.log(
        `[sync] ${project.githubFullName}: tracked branch heads unchanged, skipping snapshot`
      );
      return;
    }

    const [snapshot] = await this.db
      .insert(backupSnapshots)
      .values({
        projectId,
        triggerSource,
        status: 'pending',
        branchRefs: {},
        contentHash: hasPreflightRefs ? computeContentHash(preflightRefs) : null,
      })
      .returning();

    const snapshotId = snapshot!.id;
    const workDir = path.join('/tmp', `sync-${snapshotId}`);
    let installationToken = '';

    try {
      if (!owner?.githubInstallationId) {
        throw new Error('GitHub App installation ID is not configured');
      }

      const sizeKb = await this.github.getRepoSizeKb(owner.githubInstallationId, project.githubFullName);
      if (sizeKb * 1024 > this.maxRepoSizeBytes) {
        throw new Error(`Repository size (${sizeKb} KB) exceeds MAX_REPO_SIZE_BYTES`);
      }

      installationToken = await this.github.mintInstallationToken(owner.githubInstallationId);
      const cloneUrl = `https://x-access-token:${installationToken}@github.com/${project.githubFullName}.git`;

      await fs.mkdir(workDir, { recursive: true });
      const repoDir = path.join(workDir, 'repo.git');
      await execFileAsync('git', ['init', '--bare', repoDir], { timeout: 30_000 });

      // Fetch only tracked branches to avoid wasting /tmp and bandwidth on untracked refs
      const branchRefs: Record<string, string> = {};
      const validRefs: string[] = [];
      const missingBranches: string[] = [];

      for (const branch of project.trackedBranches) {
        try {
          await execFileAsync(
            'git',
            ['-C', repoDir, 'fetch', '--no-tags', cloneUrl, `+refs/heads/${branch}:refs/heads/${branch}`],
            { timeout: GIT_TIMEOUT_MS }
          );
          const { stdout } = await execFileAsync(
            'git',
            ['-C', repoDir, 'rev-parse', `refs/heads/${branch}`],
            { timeout: 30_000 }
          );
          const sha = stdout.trim();
          branchRefs[branch] = sha;
          validRefs.push(`refs/heads/${branch}`);
        } catch {
          missingBranches.push(branch);
        }
      }

      if (validRefs.length === 0) {
        throw new Error(`None of the tracked branches exist on remote: ${project.trackedBranches.join(', ')}`);
      }

      // Tags are best-effort: a tag fetch failure must not discard a good
      // branch snapshot. Tags make releases restorable from the bundle.
      const tagRefs: string[] = [];
      try {
        await execFileAsync(
          'git',
          ['-C', repoDir, 'fetch', cloneUrl, '+refs/tags/*:refs/tags/*'],
          { timeout: GIT_TIMEOUT_MS }
        );
        const { stdout: tagOutput } = await execFileAsync(
          'git',
          ['-C', repoDir, 'for-each-ref', '--format=%(refname)', 'refs/tags'],
          { timeout: 30_000 }
        );
        for (const ref of tagOutput.split(/\r?\n/)) {
          const trimmed = ref.trim();
          if (trimmed.startsWith('refs/tags/')) tagRefs.push(trimmed);
        }
      } catch (err) {
        console.error(`[sync] ${project.githubFullName}: could not fetch tags`, err);
      }

      // Re-check after fetching: a race or a branch that disappeared between
      // the pre-flight and the fetch must not produce a duplicate bundle.
      const contentHash = computeContentHash(branchRefs);
      if (latestHash && contentHash === latestHash) {
        await this.db.delete(backupSnapshots).where(eq(backupSnapshots.id, snapshotId));
        console.log(
          `[sync] ${project.githubFullName}: fetched heads match the stored snapshot, skipping`
        );
        return;
      }

      const bundlePath = path.join(workDir, 'repo.bundle');
      await execFileAsync(
        'git',
        ['-C', repoDir, 'bundle', 'create', bundlePath, ...validRefs, ...tagRefs],
        { timeout: GIT_TIMEOUT_MS }
      );

      // Integrity verification before uploading
      await execFileAsync('git', ['-C', repoDir, 'bundle', 'verify', bundlePath], {
        timeout: 60_000,
      });

      const stat = await fs.stat(bundlePath);
      const objectKey = `private-backups/${projectId}/${snapshotId}/${bundleFilename(
        project.githubFullName,
        new Date()
      )}`;
      await this.storage.uploadFile(objectKey, bundlePath, 'application/octet-stream');

      // Record per-branch snapshot_refs
      const refRows = [
        ...Object.entries(branchRefs).map(([refName, commitSha]) => ({
          snapshotId,
          refName,
          refType: 'branch',
          commitSha,
          status: 'ok',
        })),
        ...missingBranches.map((refName) => ({
          snapshotId,
          refName,
          refType: 'branch',
          commitSha: 'missing',
          status: 'missing',
        })),
      ];
      if (refRows.length > 0) {
        await this.db.insert(snapshotRefs).values(refRows);
      }

      try {
        await this.db
          .update(backupSnapshots)
          .set({
            branchRefs,
            contentHash,
            bundleObjectKey: objectKey,
            sizeBytes: stat.size,
            status: 'completed',
            errorMessage: missingBranches.length > 0 ? `Missing remote branches: ${missingBranches.join(', ')}` : null,
          })
          .where(eq(backupSnapshots.id, snapshotId));
      } catch (err) {
        // A parallel worker may have completed the same head set first. The
        // partial unique index turns that race into a discarded duplicate.
        if (isUniqueViolation(err)) {
          await this.storage.deleteObject(objectKey).catch(() => undefined);
          await this.db.delete(backupSnapshots).where(eq(backupSnapshots.id, snapshotId));
          console.log(`[sync] ${project.githubFullName}: duplicate content hash, discarded`);
          return;
        }
        throw err;
      }

      try {
        await this.pruneRetention(projectId, project.retentionLimit);
      } catch (retentionError) {
        // The snapshot is already stored; a retention failure must not mark it failed.
        console.error(
          `[sync] ${project.githubFullName}: retention failed`,
          retentionError
        );
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const safeMessage = redactToken(rawMessage, installationToken);
      await this.db
        .update(backupSnapshots)
        .set({
          status: 'failed',
          errorMessage: safeMessage,
        })
        .where(eq(backupSnapshots.id, snapshotId));
      await sendBackupFailureAlert(project.githubFullName, safeMessage);
    } finally {
      await fs.rm(workDir, { recursive: true, force: true });
    }
  }

  /** Protects the latest snapshot covering each branch so active branches never prune quiet ones. */
  private async pruneRetention(projectId: string, retentionLimit: number): Promise<void> {
    // Collapse identical head sets first so duplicates do not count against
    // the retention window (or keep paying for storage).
    await pruneDuplicateSnapshots(this.db, this.storage, projectId);

    const all = await this.db
      .select()
      .from(backupSnapshots)
      .where(eq(backupSnapshots.projectId, projectId))
      .orderBy(desc(backupSnapshots.createdAt));

    const completed = all.filter((s) => s.status === 'completed');
    const protectedIds = new Set<string>();
    const seenBranches = new Set<string>();

    for (const snap of completed) {
      for (const branch of Object.keys(snap.branchRefs)) {
        if (!seenBranches.has(branch)) {
          seenBranches.add(branch);
          protectedIds.add(snap.id);
        }
      }
    }

    const candidates = completed
      .slice(retentionLimit)
      .filter((snap) => !protectedIds.has(snap.id));

    if (candidates.length > 0) {
      const keys = candidates
        .map((snap) => snap.bundleObjectKey)
        .filter((key): key is string => Boolean(key));
      const failed = keys.length > 0 ? new Set(await this.storage.deleteObjects(keys)) : new Set<string>();
      for (const key of failed) {
        console.error(`[retention] could not delete ${key}; keeping its snapshot row`);
      }
      const removable = candidates.filter(
        (snap) => !snap.bundleObjectKey || !failed.has(snap.bundleObjectKey)
      );
      for (let i = 0; i < removable.length; i += 500) {
        const ids = removable.slice(i, i + 500).map((snap) => snap.id);
        await this.db.delete(backupSnapshots).where(inArray(backupSnapshots.id, ids));
      }
    }

    await pruneStaleFailures(this.db, projectId);
  }

  /**
   * Called by the poller (startup + every 6h) so quiet projects also shed
   * duplicate bundles and stale failure rows.
   */
  public async runMaintenance(): Promise<{
    duplicatesRemoved: number;
    hashesFilled: number;
    failuresRemoved: number;
    bytesReclaimed: number;
  }> {
    const duplicates = await pruneDuplicateSnapshots(this.db, this.storage);
    const failuresRemoved = await pruneStaleFailures(this.db);

    if (duplicates.duplicatesRemoved > 0 || failuresRemoved > 0) {
      console.log(
        `[maintenance] removed ${duplicates.duplicatesRemoved} duplicate snapshot(s) ` +
          `(${duplicates.bytesReclaimed} bytes), ${failuresRemoved} stale failure(s)`
      );
    }

    return { ...duplicates, failuresRemoved };
  }
}
