import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  confirmMediaSchema,
  connectProjectSchema,
  presignMediaSchema,
  updateProjectSchema,
  updateSiteSettingsSchema,
  type AdminProjectDTO,
  type BackupSnapshotDTO,
  type MediaAssetDTO,
} from '@portfolio/shared';
import type { Database } from '../db/index.js';
import { backupSnapshots, mediaAssets, ownerAuth, projects, siteSettings } from '../db/schema.js';
import type { GitHubAppClient } from '../lib/github.js';
import { publishAndRevalidate } from '../lib/manifest.js';
import type { StorageClient } from '../lib/s3.js';
import { requireOwnerSession } from '../middleware/auth.js';
import type { SyncWorker } from '../worker/sync.js';

function mapSnapshot(row: typeof backupSnapshots.$inferSelect): BackupSnapshotDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    branchRefs: row.branchRefs,
    bundleObjectKey: row.bundleObjectKey,
    sizeBytes: row.sizeBytes,
    triggerSource: row.triggerSource,
    status: row.status,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapMedia(row: typeof mediaAssets.$inferSelect, storage: StorageClient): MediaAssetDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    altText: row.altText,
    privateObjectKey: row.privateObjectKey,
    publicObjectKey: row.publicObjectKey,
    publicUrl: row.publicObjectKey ? storage.getPublicUrl(row.publicObjectKey) : null,
    isPublicCover: row.isPublicCover,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapProject(
  row: typeof projects.$inferSelect,
  latestSnapshot: typeof backupSnapshots.$inferSelect | null
): AdminProjectDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    contentMd: row.contentMd,
    techStack: row.techStack,
    visibility: row.visibility,
    githubRepoId: row.githubRepoId,
    githubFullName: row.githubFullName,
    trackedBranches: row.trackedBranches,
    retentionLimit: row.retentionLimit,
    latestSnapshot: latestSnapshot ? mapSnapshot(latestSnapshot) : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  db: Database,
  storage: StorageClient,
  github: GitHubAppClient,
  worker: SyncWorker
): Promise<void> {
  app.addHook('preHandler', async (request, reply) => {
    if (request.url.startsWith('/api/admin')) {
      await requireOwnerSession(request, reply);
    }
  });

  app.get('/api/admin/github/repos', async (_request, reply) => {
    try {
      const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
      let installationId = owner?.githubInstallationId ?? null;
      if (!installationId) {
        installationId = await github.discoverInstallationId();
        if (installationId) {
          await db
            .update(ownerAuth)
            .set({ githubInstallationId: installationId, updatedAt: new Date() })
            .where(eq(ownerAuth.id, 1));
        }
      }
      if (!installationId) {
        return reply.code(400).send({
          error: 'GitHub App installation not found. Install the GitHub App on your account first.',
        });
      }
      try {
        const repos = await github.listInstallationRepos(installationId);
        return { installationId, repos };
      } catch (err) {
        // Re-discover in case the saved installationId is stale or was uninstalled/reinstalled.
        if (err instanceof Error && err.message.includes('404')) {
          const freshId = await github.discoverInstallationId();
          if (freshId && freshId !== installationId) {
            await db
              .update(ownerAuth)
              .set({ githubInstallationId: freshId, updatedAt: new Date() })
              .where(eq(ownerAuth.id, 1));
            const repos = await github.listInstallationRepos(freshId);
            return { installationId: freshId, repos };
          }
        }
        throw err;
      }
    } catch (err) {
      return reply.code(502).send({
        error: err instanceof Error ? err.message : 'Failed to load GitHub App repositories',
      });
    }
  });

  app.get('/api/admin/github/branches', async (request, reply) => {
    const { repoFullName } = request.query as { repoFullName?: string };
    if (!repoFullName || !/^[^/\s]+\/[^/\s]+$/.test(repoFullName)) {
      return reply.code(400).send({ error: 'Invalid repoFullName query parameter' });
    }
    try {
      const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
      if (!owner?.githubInstallationId) {
        return reply.code(400).send({ error: 'GitHub App installation not configured' });
      }
      const info = await github.listRepoBranches(owner.githubInstallationId, repoFullName);
      return { branches: info.branches, defaultBranch: info.defaultBranch };
    } catch (err) {
      return reply.code(502).send({
        error: err instanceof Error ? err.message : 'Failed to load repository branches',
      });
    }
  });

  app.get('/api/admin/settings', async () => {
    const [settings] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
    const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    return {
      ownerName: settings?.ownerName ?? 'Portfolio Owner',
      headline: settings?.headline ?? 'Software Engineer',
      bioMd: settings?.bioMd ?? '',
      skills: settings?.skills ?? [],
      contactLinks: settings?.contactLinks ?? [],
      updatedAt: (settings?.updatedAt ?? new Date()).toISOString(),
      githubInstallationId: owner?.githubInstallationId ?? null,
    };
  });

  app.put('/api/admin/settings', async (request, reply) => {
    const parsed = updateSiteSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { ownerName, headline, bioMd, skills, contactLinks, githubInstallationId } = parsed.data;

    const [updated] = await db
      .insert(siteSettings)
      .values({ id: 1, ownerName, headline, bioMd, skills, contactLinks, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { ownerName, headline, bioMd, skills, contactLinks, updatedAt: new Date() },
      })
      .returning();

    if (githubInstallationId !== undefined) {
      await db
        .update(ownerAuth)
        .set({ githubInstallationId, updatedAt: new Date() })
        .where(eq(ownerAuth.id, 1));
    }

    await publishAndRevalidate(db, storage, []);
    return {
      ownerName: updated!.ownerName,
      headline: updated!.headline,
      bioMd: updated!.bioMd,
      skills: updated!.skills,
      contactLinks: updated!.contactLinks,
      updatedAt: updated!.updatedAt.toISOString(),
    };
  });

  app.get('/api/admin/projects', async () => {
    const rows = await db.select().from(projects).orderBy(desc(projects.updatedAt));
    const result: AdminProjectDTO[] = [];
    for (const row of rows) {
      const [latest] = await db
        .select()
        .from(backupSnapshots)
        .where(eq(backupSnapshots.projectId, row.id))
        .orderBy(desc(backupSnapshots.createdAt))
        .limit(1);
      result.push(mapProject(row, latest ?? null));
    }
    return result;
  });

  app.post('/api/admin/projects', async (request, reply) => {
    const parsed = connectProjectSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const [created] = await db
      .insert(projects)
      .values({
        githubRepoId: parsed.data.githubRepoId,
        githubFullName: parsed.data.githubFullName,
        title: parsed.data.title,
        slug: parsed.data.slug,
        trackedBranches: parsed.data.trackedBranches,
        visibility: 'private',
        retentionLimit: 10,
      })
      .returning();

    worker.enqueue(created!.id, 'manual');
    return reply.code(201).send(mapProject(created!, null));
  });

  app.get('/api/admin/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [row] = await db.select().from(projects).where(eq(projects.id, id));
    if (!row) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    const snapshots = await db
      .select()
      .from(backupSnapshots)
      .where(eq(backupSnapshots.projectId, id))
      .orderBy(desc(backupSnapshots.createdAt));
    const assets = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.projectId, id))
      .orderBy(desc(mediaAssets.createdAt));

    return {
      project: mapProject(row, snapshots[0] ?? null),
      snapshots: snapshots.map(mapSnapshot),
      mediaAssets: assets.map((a) => mapMedia(a, storage)),
    };
  });

  app.patch('/api/admin/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = updateProjectSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const nextVisibility = parsed.data.visibility ?? existing.visibility;
    if (existing.visibility !== nextVisibility) {
      const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.projectId, id));
      if (nextVisibility === 'public') {
        for (const asset of assets) {
          const publicKey = `public-media/${id}/${asset.id}`;
          await storage.copyObject(asset.privateObjectKey, publicKey);
          await db.update(mediaAssets).set({ publicObjectKey: publicKey }).where(eq(mediaAssets.id, asset.id));
        }
      } else {
        await storage.deletePrefix(`public-media/${id}/`);
        await db.update(mediaAssets).set({ publicObjectKey: null }).where(eq(mediaAssets.projectId, id));
      }
    }

    const [updated] = await db
      .update(projects)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id))
      .returning();

    await publishAndRevalidate(db, storage, [updated!.slug]);

    const [latest] = await db
      .select()
      .from(backupSnapshots)
      .where(eq(backupSnapshots.projectId, id))
      .orderBy(desc(backupSnapshots.createdAt))
      .limit(1);

    return mapProject(updated!, latest ?? null);
  });

  app.delete('/api/admin/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    await storage.deletePrefix(`private-backups/${id}/`);
    await storage.deletePrefix(`private-media/${id}/`);
    await storage.deletePrefix(`public-media/${id}/`);
    await db.delete(projects).where(eq(projects.id, id));
    await publishAndRevalidate(db, storage, [existing.slug]);
    return { ok: true };
  });

  app.post('/api/admin/projects/:id/sync', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    worker.enqueue(id, 'manual');
    return reply.code(202).send({ queued: true });
  });

  app.post('/api/admin/projects/:id/media/presign', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    const parsed = presignMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const assetId = crypto.randomUUID();
    const objectKey = `private-media/${id}/${assetId}`;
    const uploadUrl = await storage.createPresignedPutUrl(
      objectKey,
      parsed.data.mimeType,
      parsed.data.sizeBytes
    );
    return { uploadUrl, objectKey, assetId };
  });

  app.post('/api/admin/projects/:id/media', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    const parsed = confirmMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const head = await storage.headObject(parsed.data.objectKey);
    if (!head.exists) {
      return reply.code(400).send({ error: 'Uploaded media object not found in storage' });
    }

    if (parsed.data.isPublicCover) {
      await db.update(mediaAssets).set({ isPublicCover: false }).where(eq(mediaAssets.projectId, id));
    }

    let publicKey: string | null = null;
    if (existing.visibility === 'public') {
      publicKey = `public-media/${id}/${parsed.data.assetId}`;
      await storage.copyObject(parsed.data.objectKey, publicKey);
    }

    const [created] = await db
      .insert(mediaAssets)
      .values({
        id: parsed.data.assetId,
        projectId: id,
        filename: parsed.data.filename,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        altText: parsed.data.altText,
        privateObjectKey: parsed.data.objectKey,
        publicObjectKey: publicKey,
        isPublicCover: parsed.data.isPublicCover,
      })
      .returning();

    if (existing.visibility === 'public') {
      await publishAndRevalidate(db, storage, [existing.slug]);
    }
    return reply.code(201).send(mapMedia(created!, storage));
  });

  app.delete('/api/admin/media/:assetId', async (request, reply) => {
    const { assetId } = request.params as { assetId: string };
    const [asset] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, assetId));
    if (!asset) {
      return reply.code(404).send({ error: 'Media asset not found' });
    }
    const [proj] = await db.select().from(projects).where(eq(projects.id, asset.projectId));

    await storage.deleteObject(asset.privateObjectKey);
    if (asset.publicObjectKey) {
      await storage.deleteObject(asset.publicObjectKey);
    }
    await db.delete(mediaAssets).where(eq(mediaAssets.id, assetId));

    if (proj?.visibility === 'public') {
      await publishAndRevalidate(db, storage, [proj.slug]);
    }
    return { ok: true };
  });

  app.get('/api/admin/snapshots/:snapshotId/download', async (request, reply) => {
    const { snapshotId } = request.params as { snapshotId: string };
    const [snapshot] = await db
      .select()
      .from(backupSnapshots)
      .where(eq(backupSnapshots.id, snapshotId));
    if (!snapshot?.bundleObjectKey) {
      return reply.code(404).send({ error: 'Snapshot bundle not found' });
    }
    const downloadUrl = await storage.createPresignedGetUrl(snapshot.bundleObjectKey, 300);
    return { downloadUrl, expiresInSeconds: 300 };
  });

  app.post('/api/admin/revalidate', async () => {
    await publishAndRevalidate(db, storage, []);
    return { ok: true };
  });
}
