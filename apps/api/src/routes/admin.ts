import crypto from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  confirmMediaSchema,
  connectProjectSchema,
  createPostSchema,
  presignMediaSchema,
  updatePostSchema,
  updateProjectSchema,
  updateSiteSettingsSchema,
  type AdminPostDTO,
  type AdminProjectDTO,
  type AvailabilityStatus,
  type BackupSnapshotDTO,
  type MediaAssetDTO,
  type MediaRole,
  type ProjectMetricDTO,
  type ProjectSectionDTO,
  type ProjectStatus,
  type PublishState,
  type RepoMetadataDTO,
  type SectionKind,
} from '@portfolio/shared';
import type { Database } from '../db/index.js';
import {
  backupSnapshots,
  mediaAssets,
  ownerAuth,
  posts,
  projectMetrics,
  projectSections,
  projects,
  repoMetadata,
  siteSettings,
} from '../db/schema.js';
import type { GitHubAppClient } from '../lib/github.js';
import { formatRepoTitle, runSmartImport } from '../lib/importer.js';
import { buildPublicProjectFromRows, publishAndRevalidate } from '../lib/manifest.js';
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
    caption: row.caption,
    role: (row.role as MediaRole) ?? 'gallery',
    sortOrder: row.sortOrder,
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
    tagline: row.tagline,
    summary: row.summary,
    contentMd: row.contentMd,
    category: row.category,
    status: (row.status as ProjectStatus) ?? 'shipped',
    role: row.role,
    teamSize: row.teamSize,
    startedOn: row.startedOn,
    endedOn: row.endedOn,
    featured: row.featured,
    sortOrder: row.sortOrder,
    techStack: row.techStack,
    liveUrl: row.liveUrl,
    demoVideoUrl: row.demoVideoUrl,
    docsUrl: row.docsUrl,
    showRepoLink: row.showRepoLink,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    publishState: (row.publishState as PublishState) ?? 'draft',
    lockedFields: row.lockedFields,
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

function mapPost(row: typeof posts.$inferSelect): AdminPostDTO {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    contentMd: row.contentMd,
    tags: row.tags,
    published: row.published,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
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
      tagline: settings?.tagline ?? '',
      bioMd: settings?.bioMd ?? '',
      location: settings?.location ?? '',
      timezone: settings?.timezone ?? '',
      availabilityStatus: (settings?.availabilityStatus as AvailabilityStatus) ?? 'open',
      availabilityNote: settings?.availabilityNote ?? '',
      emailPublic: settings?.emailPublic ?? '',
      bookingUrl: settings?.bookingUrl ?? '',
      skills: settings?.skills ?? [],
      contactLinks: settings?.contactLinks ?? [],
      seoTitle: settings?.seoTitle ?? '',
      seoDescription: settings?.seoDescription ?? '',
      themeAccent: settings?.themeAccent ?? '#10b981',
      updatedAt: (settings?.updatedAt ?? new Date()).toISOString(),
      githubInstallationId: owner?.githubInstallationId ?? null,
    };
  });

  app.put('/api/admin/settings', async (request, reply) => {
    const parsed = updateSiteSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { githubInstallationId, ...fields } = parsed.data;

    const [updated] = await db
      .insert(siteSettings)
      .values({ id: 1, ...fields, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { ...fields, updatedAt: new Date() },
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
      tagline: updated!.tagline,
      bioMd: updated!.bioMd,
      location: updated!.location,
      timezone: updated!.timezone,
      availabilityStatus: updated!.availabilityStatus,
      availabilityNote: updated!.availabilityNote,
      emailPublic: updated!.emailPublic,
      bookingUrl: updated!.bookingUrl,
      skills: updated!.skills,
      contactLinks: updated!.contactLinks,
      seoTitle: updated!.seoTitle,
      seoDescription: updated!.seoDescription,
      themeAccent: updated!.themeAccent,
      updatedAt: updated!.updatedAt.toISOString(),
    };
  });

  app.get('/api/admin/projects', async () => {
    const [rows, allSnapshots] = await Promise.all([
      db.select().from(projects).orderBy(asc(projects.sortOrder), desc(projects.updatedAt)),
      db.select().from(backupSnapshots).orderBy(desc(backupSnapshots.createdAt)),
    ]);

    const latestByProject = new Map<string, typeof backupSnapshots.$inferSelect>();
    for (const snap of allSnapshots) {
      if (!latestByProject.has(snap.projectId)) {
        latestByProject.set(snap.projectId, snap);
      }
    }

    return rows.map((row) => mapProject(row, latestByProject.get(row.id) ?? null));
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

    if (parsed.data.importContent !== false) {
      await runSmartImport(db, github, storage, created!.id).catch((err) => {
        request.log.warn(err, 'Smart import partial failure');
      });
    }

    worker.enqueue(created!.id, 'manual');
    const [refreshed] = await db.select().from(projects).where(eq(projects.id, created!.id));
    return reply.code(201).send(mapProject(refreshed ?? created!, null));
  });

  app.post('/api/admin/projects/bulk', async (request, reply) => {
    const body = request.body as {
      repos?: Array<{
        githubRepoId: number;
        githubFullName: string;
        defaultBranch: string;
        mode: 'showcase' | 'backup_only';
      }>;
    };
    const items = body?.repos ?? [];
    if (!Array.isArray(items) || items.length === 0) {
      return reply.code(400).send({ error: 'Expected non-empty repos array' });
    }

    const connected: AdminProjectDTO[] = [];
    for (const item of items) {
      const repoName = item.githubFullName.split('/')[1] ?? `project-${item.githubRepoId}`;
      const baseSlug = repoName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `project-${item.githubRepoId}`;
      const [created] = await db
        .insert(projects)
        .values({
          githubRepoId: item.githubRepoId,
          githubFullName: item.githubFullName,
          title: formatRepoTitle(item.githubFullName),
          slug: baseSlug,
          trackedBranches: [item.defaultBranch || 'main'],
          visibility: 'private',
          featured: item.mode === 'showcase',
          retentionLimit: 10,
        })
        .onConflictDoNothing()
        .returning();

      if (created) {
        if (item.mode === 'showcase') {
          await runSmartImport(db, github, storage, created.id).catch(() => undefined);
        }
        worker.enqueue(created.id, 'manual');
        const [refreshed] = await db.select().from(projects).where(eq(projects.id, created.id));
        connected.push(mapProject(refreshed ?? created, null));
      }
    }
    return reply.code(201).send({ connected });
  });

  app.post('/api/admin/projects/:id/refresh', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    await runSmartImport(db, github, storage, id);
    const [updated] = await db.select().from(projects).where(eq(projects.id, id));
    return mapProject(updated!, null);
  });

  app.get('/api/admin/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [row] = await db.select().from(projects).where(eq(projects.id, id));
    if (!row) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    const [snapshots, assets, sections, metrics, metaRows] = await Promise.all([
      db.select().from(backupSnapshots).where(eq(backupSnapshots.projectId, id)).orderBy(desc(backupSnapshots.createdAt)),
      db.select().from(mediaAssets).where(eq(mediaAssets.projectId, id)).orderBy(asc(mediaAssets.sortOrder), desc(mediaAssets.createdAt)),
      db.select().from(projectSections).where(eq(projectSections.projectId, id)).orderBy(asc(projectSections.sortOrder)),
      db.select().from(projectMetrics).where(eq(projectMetrics.projectId, id)).orderBy(asc(projectMetrics.sortOrder)),
      db.select().from(repoMetadata).where(eq(repoMetadata.projectId, id)),
    ]);

    const meta = metaRows[0];
    const repoMetaDto: RepoMetadataDTO | null = meta
      ? {
          description: meta.description,
          homepage: meta.homepage,
          topics: meta.topics,
          languages: meta.languages,
          stars: meta.stars,
          forks: meta.forks,
          license: meta.license,
          isPrivate: meta.isPrivate,
          repoCreatedAt: meta.repoCreatedAt,
          pushedAt: meta.pushedAt,
          detectedStack: meta.detectedStack,
          fetchedAt: meta.fetchedAt.toISOString(),
        }
      : null;

    const sectionDtos: ProjectSectionDTO[] = sections.map((s) => ({
      id: s.id,
      kind: s.kind as SectionKind,
      title: s.title,
      bodyMd: s.bodyMd,
      sortOrder: s.sortOrder,
    }));

    const metricDtos: ProjectMetricDTO[] = metrics.map((m) => ({
      id: m.id,
      label: m.label,
      value: m.value,
      sortOrder: m.sortOrder,
    }));

    return {
      project: mapProject(row, snapshots[0] ?? null),
      snapshots: snapshots.map(mapSnapshot),
      mediaAssets: assets.map((a) => mapMedia(a, storage)),
      sections: sectionDtos,
      metrics: metricDtos,
      repoMetadata: repoMetaDto,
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

    const { sections, metrics, ...projectFields } = parsed.data;
    const nextVisibility = projectFields.visibility ?? existing.visibility;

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

    if (sections !== undefined) {
      await db.delete(projectSections).where(eq(projectSections.projectId, id));
      if (sections.length > 0) {
        await db.insert(projectSections).values(
          sections.map((s, idx) => ({
            projectId: id,
            kind: s.kind,
            title: s.title,
            bodyMd: s.bodyMd,
            sortOrder: s.sortOrder ?? idx,
          }))
        );
      }
    }

    if (metrics !== undefined) {
      await db.delete(projectMetrics).where(eq(projectMetrics.projectId, id));
      if (metrics.length > 0) {
        await db.insert(projectMetrics).values(
          metrics.map((m, idx) => ({
            projectId: id,
            label: m.label,
            value: m.value,
            sortOrder: m.sortOrder ?? idx,
          }))
        );
      }
    }

    const [updated] = await db
      .update(projects)
      .set({
        ...projectFields,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id))
      .returning();

    if (existing.visibility !== nextVisibility || updated!.publishState !== 'published') {
      await publishAndRevalidate(db, storage, [updated!.slug]);
    }

    const [latest] = await db
      .select()
      .from(backupSnapshots)
      .where(eq(backupSnapshots.projectId, id))
      .orderBy(desc(backupSnapshots.createdAt))
      .limit(1);

    return mapProject(updated!, latest ?? null);
  });

  app.post('/api/admin/projects/:id/publish', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [proj] = await db.select().from(projects).where(eq(projects.id, id));
    if (!proj) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const [assets, sections, metrics, metaRows] = await Promise.all([
      db.select().from(mediaAssets).where(eq(mediaAssets.projectId, id)),
      db.select().from(projectSections).where(eq(projectSections.projectId, id)),
      db.select().from(projectMetrics).where(eq(projectMetrics.projectId, id)),
      db.select().from(repoMetadata).where(eq(repoMetadata.projectId, id)),
    ]);

    const snapshot = buildPublicProjectFromRows(proj, assets, sections, metrics, metaRows[0], storage);
    await db
      .update(projects)
      .set({
        publishState: 'published',
        publishedSnapshot: snapshot,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id));

    await publishAndRevalidate(db, storage, [proj.slug]);
    return { ok: true, publishedSnapshot: snapshot };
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
        caption: parsed.data.caption,
        role: parsed.data.role,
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

  // Writing / Blog routes
  app.get('/api/admin/posts', async () => {
    const rows = await db.select().from(posts).orderBy(desc(posts.updatedAt));
    return rows.map(mapPost);
  });

  app.post('/api/admin/posts', async (request, reply) => {
    const parsed = createPostSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const [created] = await db
      .insert(posts)
      .values({
        ...parsed.data,
        publishedAt: parsed.data.published ? new Date() : null,
      })
      .returning();
    if (created!.published) {
      await publishAndRevalidate(db, storage, []);
    }
    return reply.code(201).send(mapPost(created!));
  });

  app.patch('/api/admin/posts/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = updatePostSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const [existing] = await db.select().from(posts).where(eq(posts.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Post not found' });
    }
    const nextPublished = parsed.data.published ?? existing.published;
    const [updated] = await db
      .update(posts)
      .set({
        ...parsed.data,
        publishedAt: nextPublished && !existing.publishedAt ? new Date() : existing.publishedAt,
        updatedAt: new Date(),
      })
      .where(eq(posts.id, id))
      .returning();

    await publishAndRevalidate(db, storage, []);
    return mapPost(updated!);
  });

  app.delete('/api/admin/posts/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(posts).where(eq(posts.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Post not found' });
    }
    await db.delete(posts).where(eq(posts.id, id));
    if (existing.published) {
      await publishAndRevalidate(db, storage, []);
    }
    return { ok: true };
  });
}
