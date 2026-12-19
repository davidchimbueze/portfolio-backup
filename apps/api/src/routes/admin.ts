import crypto from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  confirmMediaSchema,
  confirmSiteMediaSchema,
  connectProjectSchema,
  createPostSchema,
  createProjectMetricSchema,
  createProjectSchema,
  createProjectSectionSchema,
  filterUnimportedRepos,
  importGitHubMediaSchema,
  MAX_MEDIA_SIZE_BYTES,
  MAX_SITE_IMAGE_SIZE_BYTES,
  MAX_SITE_RESUME_SIZE_BYTES,
  presignMediaSchema,
  presignSiteMediaSchema,
  pruneSnapshotsSchema,
  publicLayoutSchema,
  reorderMediaSchema,
  resolvePublicLayout,
  revalidatePayloadSchema,
  siteMediaKindSchema,
  updateMediaSchema,
  updatePostSchema,
  updateProjectMetricSchema,
  updateProjectSchema,
  updateProjectSectionSchema,
  updateSiteSettingsSchema,
  type AdminMediaRowDTO,
  type AdminPostDTO,
  type AdminProjectDTO,
  type AdminSnapshotRowDTO,
  type AvailabilityStatus,
  type BackupSnapshotDTO,
  type MediaAssetDTO,
  type MediaFitMode,
  type MediaFrameBg,
  type MediaRole,
  type PostKind,
  type ProjectMetricDTO,
  type ProjectSectionDTO,
  type ProjectSource,
  type ProjectStatus,
  type PublishState,
  type RepoMetadataDTO,
  type SectionKind,
  type SiteMediaKind,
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
import { triggerFrontendRevalidate } from '../lib/revalidate.js';
import { normalizeImageBuffer } from '../lib/image-normalize.js';
import { normalizeStoredImage } from '../lib/media-store.js';
import { bundleFilename } from '../lib/snapshot-filename.js';
import type { StorageClient } from '../lib/s3.js';
import { requireOwnerSession } from '../middleware/auth.js';
import {
  buildCronForDayOfMonth,
  executeOffsiteExport,
  isExportRunning,
  readOffsiteCredentials,
  rescheduleExportScheduler,
} from '../worker/export-scheduler.js';
import type { SyncWorker } from '../worker/sync.js';

function mapSnapshot(row: typeof backupSnapshots.$inferSelect): BackupSnapshotDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    contentHash: row.contentHash,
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
    width: row.width ?? null,
    height: row.height ?? null,
    fitMode: (row.fitMode as MediaFitMode) ?? 'auto',
    frameBg: (row.frameBg as MediaFrameBg) ?? 'auto',
    createdAt: row.createdAt.toISOString(),
  };
}

function mapProject(
  row: typeof projects.$inferSelect,
  latestSnapshot: typeof backupSnapshots.$inferSelect | null,
  extras: { hasCover?: boolean; snapshotCount?: number; sectionCount?: number } = {}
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
    homeMetricsLimit: row.homeMetricsLimit,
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
    source: (row.source as ProjectSource) ?? 'github',
    trackedBranches: row.trackedBranches,
    retentionLimit: row.retentionLimit,
    latestSnapshot: latestSnapshot ? mapSnapshot(latestSnapshot) : null,
    hasCover: extras.hasCover ?? false,
    snapshotCount: extras.snapshotCount ?? 0,
    sectionCount: extras.sectionCount ?? 0,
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
    kind: (row.kind as PostKind) ?? 'note',
    noticeEnabled: row.noticeEnabled,
    published: row.published,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapSection(row: typeof projectSections.$inferSelect): ProjectSectionDTO {
  return {
    id: row.id,
    kind: row.kind as SectionKind,
    title: row.title,
    bodyMd: row.bodyMd,
    sortOrder: row.sortOrder,
  };
}

function mapMetric(row: typeof projectMetrics.$inferSelect): ProjectMetricDTO {
  return {
    id: row.id,
    label: row.label,
    value: row.value,
    sortOrder: row.sortOrder,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === '23505'
  );
}

/** Patch shape for the identity asset columns on `site_settings`. */
function siteMediaPatch(
  kind: SiteMediaKind,
  key: string
): { avatarObjectKey: string } | { resumeObjectKey: string } | { ogImageObjectKey: string } {
  if (kind === 'avatar') return { avatarObjectKey: key };
  if (kind === 'resume') return { resumeObjectKey: key };
  return { ogImageObjectKey: key };
}

function siteMediaColumn(kind: SiteMediaKind): 'avatarObjectKey' | 'resumeObjectKey' | 'ogImageObjectKey' {
  if (kind === 'avatar') return 'avatarObjectKey';
  if (kind === 'resume') return 'resumeObjectKey';
  return 'ogImageObjectKey';
}

function mapSiteSettings(
  settings: typeof siteSettings.$inferSelect,
  storage: StorageClient
): Record<string, unknown> {
  return {
    ownerName: settings.ownerName,
    headline: settings.headline,
    heroTitle: settings.heroTitle,
    tagline: settings.tagline,
    bioMd: settings.bioMd,
    showBio: settings.showBio,
    location: settings.location,
    timezone: settings.timezone,
    availabilityStatus: settings.availabilityStatus,
    availabilityNote: settings.availabilityNote,
    emailPublic: settings.emailPublic,
    bookingUrl: settings.bookingUrl,
    skills: settings.skills,
    contactLinks: settings.contactLinks,
    seoTitle: settings.seoTitle,
    seoDescription: settings.seoDescription,
    themeAccent: settings.themeAccent,
    themeAccentHover: settings.themeAccentHover,
    avatarUrl: settings.avatarObjectKey ? storage.getPublicUrl(settings.avatarObjectKey) : '',
    resumeUrl: settings.resumeObjectKey ? storage.getPublicUrl(settings.resumeObjectKey) : '',
    ogImageUrl: settings.ogImageObjectKey ? storage.getPublicUrl(settings.ogImageObjectKey) : '',
    publicLayout: resolvePublicLayout(settings.publicLayout),
    updatedAt: settings.updatedAt.toISOString(),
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
      return requireOwnerSession(request, reply);
    }
  });

  /** Keep the frozen public snapshot consistent when media changes on a live project. */
  async function refreshPublishedSnapshot(proj: typeof projects.$inferSelect): Promise<void> {
    const [assets, sections, metrics, metaRows] = await Promise.all([
      db.select().from(mediaAssets).where(eq(mediaAssets.projectId, proj.id)),
      db.select().from(projectSections).where(eq(projectSections.projectId, proj.id)),
      db.select().from(projectMetrics).where(eq(projectMetrics.projectId, proj.id)),
      db.select().from(repoMetadata).where(eq(repoMetadata.projectId, proj.id)),
    ]);
    const snapshot = buildPublicProjectFromRows(proj, assets, sections, metrics, metaRows[0], storage);
    await db
      .update(projects)
      .set({ publishedSnapshot: snapshot, updatedAt: new Date() })
      .where(eq(projects.id, proj.id));
  }

  app.get('/api/admin/github/repos', async (_request, reply) => {
    const withAvailableRepos = async (
      installationId: number,
      repos: Awaited<ReturnType<typeof github.listInstallationRepos>>
    ) => {
      const projectRows = await db
        .select({ githubRepoId: projects.githubRepoId })
        .from(projects);
      const available = filterUnimportedRepos(
        repos,
        projectRows.map((row) => row.githubRepoId)
      );
      return {
        installationId,
        repos: available,
        availableCount: available.length,
        connectedCount: repos.length - available.length,
        totalCount: repos.length,
      };
    };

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
        return await withAvailableRepos(installationId, repos);
      } catch (err) {
        if (err instanceof Error && err.message.includes('404')) {
          const freshId = await github.discoverInstallationId();
          if (freshId && freshId !== installationId) {
            await db
              .update(ownerAuth)
              .set({ githubInstallationId: freshId, updatedAt: new Date() })
              .where(eq(ownerAuth.id, 1));
            const repos = await github.listInstallationRepos(freshId);
            return await withAvailableRepos(freshId, repos);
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
      heroTitle: settings?.heroTitle ?? 'Intelligence, built for the real world.',
      tagline: settings?.tagline ?? '',
      bioMd: settings?.bioMd ?? '',
      showBio: settings?.showBio ?? true,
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
      themeAccent: settings?.themeAccent ?? '#C13822',
      themeAccentHover: settings?.themeAccentHover ?? '#C9351F',
      avatarUrl: settings?.avatarObjectKey ? storage.getPublicUrl(settings.avatarObjectKey) : '',
      resumeUrl: settings?.resumeObjectKey ? storage.getPublicUrl(settings.resumeObjectKey) : '',
      ogImageUrl: settings?.ogImageObjectKey ? storage.getPublicUrl(settings.ogImageObjectKey) : '',
      publicLayout: resolvePublicLayout(settings?.publicLayout),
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
    return mapSiteSettings(updated!, storage);
  });

  // Partial updates keep each admin screen focused on its own fields. The full
  // PUT contract remains available for clients that send every setting at once.
  app.patch('/api/admin/settings', async (request, reply) => {
    const parsed = updateSiteSettingsSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { githubInstallationId, ...fields } = parsed.data;
    if (Object.keys(fields).length === 0 && githubInstallationId === undefined) {
      return reply.code(400).send({ error: 'Provide at least one setting to update' });
    }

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
    const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    return {
      ...mapSiteSettings(updated!, storage),
      githubInstallationId: owner?.githubInstallationId ?? null,
    };
  });

  app.patch('/api/admin/settings/layout', async (request, reply) => {
    const parsed = publicLayoutSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const [updated] = await db
      .insert(siteSettings)
      .values({ id: 1, publicLayout: parsed.data, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { publicLayout: parsed.data, updatedAt: new Date() },
      })
      .returning();

    await publishAndRevalidate(db, storage, []);
    return {
      publicLayout: resolvePublicLayout(updated!.publicLayout),
      updatedAt: updated!.updatedAt.toISOString(),
    };
  });

  // --- Site identity assets (portrait, résumé, social preview) -----------------

  app.post('/api/admin/site-media/presign', async (request, reply) => {
    const parsed = presignSiteMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { kind, mimeType, sizeBytes } = parsed.data;
    if (kind === 'resume' && mimeType !== 'application/pdf') {
      return reply.code(400).send({ error: 'A résumé must be uploaded as a PDF.' });
    }
    if (kind !== 'resume' && !mimeType.startsWith('image/')) {
      return reply.code(400).send({ error: 'Portrait and social preview must be images.' });
    }

    const objectKey = `public-media/site/${kind}/${crypto.randomUUID()}`;
    const uploadUrl = await storage.createPresignedPutUrl(objectKey, mimeType, sizeBytes);
    return { uploadUrl, objectKey };
  });

  app.post('/api/admin/site-media', async (request, reply) => {
    const parsed = confirmSiteMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { kind, objectKey } = parsed.data;
    if (!objectKey.startsWith(`public-media/site/${kind}/`)) {
      return reply.code(400).send({ error: 'Object key does not match the requested asset kind.' });
    }

    const head = await storage.headObject(objectKey);
    if (!head.exists) {
      return reply.code(400).send({ error: 'Uploaded asset not found in storage' });
    }

    const limit = kind === 'resume' ? MAX_SITE_RESUME_SIZE_BYTES : MAX_SITE_IMAGE_SIZE_BYTES;
    if (head.contentLength !== undefined && head.contentLength > limit) {
      await storage.deleteObject(objectKey).catch(() => undefined);
      return reply.code(413).send({
        error: `The uploaded ${kind === 'resume' ? 'résumé' : 'image'} exceeds the ${Math.round(
          limit / (1024 * 1024)
        )} MB limit.`,
      });
    }

    // Oversized images get one display-sized copy in place. Files the browser
    // already compressed are below the skip threshold and never downloaded.
    let storedBytes = head.contentLength ?? 0;
    if (kind !== 'resume') {
      const normalized = await normalizeStoredImage(storage, objectKey, head.contentLength, limit);
      if (normalized) storedBytes = normalized.bytes;
    }

    const [settings] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
    const previousKey = settings?.[siteMediaColumn(kind)] ?? '';

    const [updated] = await db
      .insert(siteSettings)
      .values({ id: 1, ...siteMediaPatch(kind, objectKey), updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { ...siteMediaPatch(kind, objectKey), updatedAt: new Date() },
      })
      .returning();

    if (previousKey && previousKey !== objectKey) {
      await storage.deleteObject(previousKey).catch(() => undefined);
    }
    await publishAndRevalidate(db, storage, []);

    return {
      kind,
      url: storage.getPublicUrl(objectKey),
      sizeBytes: storedBytes,
      updatedAt: updated!.updatedAt.toISOString(),
    };
  });

  app.delete('/api/admin/site-media/:kind', async (request, reply) => {
    const parsed = siteMediaKindSchema.safeParse((request.params as { kind: string }).kind);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Unknown asset kind.' });
    }
    const kind = parsed.data;

    const [settings] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
    const previousKey = settings?.[siteMediaColumn(kind)] ?? '';

    const [updated] = await db
      .insert(siteSettings)
      .values({ id: 1, ...siteMediaPatch(kind, ''), updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { ...siteMediaPatch(kind, ''), updatedAt: new Date() },
      })
      .returning();

    if (previousKey) {
      await storage.deleteObject(previousKey).catch(() => undefined);
    }
    await publishAndRevalidate(db, storage, []);

    return { ok: true, kind, updatedAt: updated!.updatedAt.toISOString() };
  });

  app.get('/api/admin/projects', async () => {
    const [rows, allSnapshots, mediaRows, sectionRows] = await Promise.all([
      db.select().from(projects).orderBy(asc(projects.sortOrder), desc(projects.updatedAt)),
      db.select().from(backupSnapshots).orderBy(desc(backupSnapshots.createdAt)),
      db
        .select({
          projectId: mediaAssets.projectId,
          role: mediaAssets.role,
          isPublicCover: mediaAssets.isPublicCover,
        })
        .from(mediaAssets),
      db.select({ projectId: projectSections.projectId }).from(projectSections),
    ]);

    const latestByProject = new Map<string, typeof backupSnapshots.$inferSelect>();
    const snapshotCountByProject = new Map<string, number>();
    for (const snap of allSnapshots) {
      if (!latestByProject.has(snap.projectId)) {
        latestByProject.set(snap.projectId, snap);
      }
      snapshotCountByProject.set(snap.projectId, (snapshotCountByProject.get(snap.projectId) ?? 0) + 1);
    }

    const projectsWithCover = new Set(
      mediaRows.filter((m) => m.isPublicCover || m.role === 'cover').map((m) => m.projectId)
    );

    const sectionCountByProject = new Map<string, number>();
    for (const section of sectionRows) {
      sectionCountByProject.set(section.projectId, (sectionCountByProject.get(section.projectId) ?? 0) + 1);
    }

    return rows.map((row) =>
      mapProject(row, latestByProject.get(row.id) ?? null, {
        hasCover: projectsWithCover.has(row.id),
        snapshotCount: snapshotCountByProject.get(row.id) ?? 0,
        sectionCount: sectionCountByProject.get(row.id) ?? 0,
      })
    );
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
        retentionLimit: 5,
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
          retentionLimit: 5,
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

  /**
   * Creates a case study without a GitHub connection. Manual projects keep a
   * null `githubRepoId`, so backup/sync endpoints reject them instead of trying
   * to clone an empty repository name.
   */
  app.post('/api/admin/projects/manual', async (request, reply) => {
    const parsed = createProjectSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const { sections, metrics, ...fields } = parsed.data;
    let created: typeof projects.$inferSelect | undefined;
    try {
      [created] = await db
        .insert(projects)
        .values({
          ...fields,
          source: 'manual',
          githubRepoId: null,
          githubFullName: '',
          trackedBranches: [],
        })
        .returning();
    } catch (err) {
      if (isUniqueViolation(err)) {
        return reply.code(409).send({ error: `A project with slug "${fields.slug}" already exists.` });
      }
      throw err;
    }

    if (sections.length > 0) {
      await db.insert(projectSections).values(
        sections.map((section, index) => ({
          projectId: created!.id,
          kind: section.kind,
          title: section.title,
          bodyMd: section.bodyMd,
          sortOrder: section.sortOrder ?? index,
        }))
      );
    }

    if (metrics.length > 0) {
      await db.insert(projectMetrics).values(
        metrics.map((metric, index) => ({
          projectId: created!.id,
          label: metric.label,
          value: metric.value,
          sortOrder: metric.sortOrder ?? index,
        }))
      );
    }

    return reply.code(201).send(
      mapProject(created!, null, {
        hasCover: false,
        snapshotCount: 0,
        sectionCount: sections.length,
      })
    );
  });

  app.post('/api/admin/projects/:id/refresh', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    if (existing.source !== 'github' || existing.githubRepoId === null) {
      return reply.code(400).send({
        error: 'This project is not connected to GitHub. Use project_update/PATCH to edit it manually.',
      });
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
      project: mapProject(row, snapshots[0] ?? null, {
        hasCover: assets.some((asset) => asset.isPublicCover || asset.role === 'cover'),
        snapshotCount: snapshots.length,
        sectionCount: sections.length,
      }),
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
      // Only published projects are allowed to place media in the public bucket.
      if (nextVisibility === 'public' && existing.publishState === 'published') {
        for (const asset of assets) {
          if (asset.publicObjectKey) continue;
          const publicKey = `public-media/${id}/${asset.id}`;
          await storage.copyObject(asset.privateObjectKey, publicKey);
          await db.update(mediaAssets).set({ publicObjectKey: publicKey }).where(eq(mediaAssets.id, asset.id));
        }
      } else if (nextVisibility === 'private') {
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
    if (proj.visibility !== 'public') {
      return reply.code(400).send({ error: 'Set the project visibility to public before publishing.' });
    }

    const [assets, sections, metrics, metaRows] = await Promise.all([
      db.select().from(mediaAssets).where(eq(mediaAssets.projectId, id)),
      db.select().from(projectSections).where(eq(projectSections.projectId, id)),
      db.select().from(projectMetrics).where(eq(projectMetrics.projectId, id)),
      db.select().from(repoMetadata).where(eq(repoMetadata.projectId, id)),
    ]);

    // Publishing is what promotes media into the public bucket, so a draft can
    // never be fetched from public storage even if its media was uploaded earlier.
    for (const asset of assets) {
      if (asset.publicObjectKey) continue;
      const publicKey = `public-media/${id}/${asset.id}`;
      await storage.copyObject(asset.privateObjectKey, publicKey);
      await db.update(mediaAssets).set({ publicObjectKey: publicKey }).where(eq(mediaAssets.id, asset.id));
      asset.publicObjectKey = publicKey;
    }

    const snapshot = buildPublicProjectFromRows(proj, assets, sections, metrics, metaRows[0], storage);
    const [updated] = await db
      .update(projects)
      .set({
        publishState: 'published',
        publishedSnapshot: snapshot,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id))
      .returning();

    await publishAndRevalidate(db, storage, [proj.slug]);
    return {
      ok: true,
      project: mapProject(updated!, null, {
        hasCover: assets.some((asset) => asset.isPublicCover || asset.role === 'cover'),
        sectionCount: sections.length,
      }),
      publishedSnapshot: snapshot,
    };
  });

  app.post('/api/admin/projects/:id/unpublish', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [proj] = await db.select().from(projects).where(eq(projects.id, id));
    if (!proj) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    // Withdraw the frozen public snapshot and remove its public media copies.
    await storage.deletePrefix(`public-media/${id}/`);
    await db.update(mediaAssets).set({ publicObjectKey: null }).where(eq(mediaAssets.projectId, id));

    const [updated] = await db
      .update(projects)
      .set({ publishState: 'draft', publishedSnapshot: null, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();

    await publishAndRevalidate(db, storage, [proj.slug]);

    const [snapshots, assets, sections] = await Promise.all([
      db.select().from(backupSnapshots).where(eq(backupSnapshots.projectId, id)).orderBy(desc(backupSnapshots.createdAt)),
      db.select().from(mediaAssets).where(eq(mediaAssets.projectId, id)),
      db.select().from(projectSections).where(eq(projectSections.projectId, id)),
    ]);
    return mapProject(updated!, snapshots[0] ?? null, {
      hasCover: assets.some((asset) => asset.isPublicCover || asset.role === 'cover'),
      snapshotCount: snapshots.length,
      sectionCount: sections.length,
    });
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
    if (existing.source !== 'github' || existing.githubRepoId === null) {
      return reply.code(400).send({ error: 'Manual projects have no GitHub repository to back up.' });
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

    // Normalize large raster images before the public copy is made, so the
    // stored metadata matches the bytes the site will serve.
    let storedMimeType: string = parsed.data.mimeType;
    let storedSizeBytes: number = parsed.data.sizeBytes;
    let storedWidth: number | null = parsed.data.width ?? null;
    let storedHeight: number | null = parsed.data.height ?? null;
    if (storedMimeType.startsWith('image/') && storedMimeType !== 'image/svg+xml') {
      const normalized = await normalizeStoredImage(
        storage,
        parsed.data.objectKey,
        head.contentLength,
        MAX_MEDIA_SIZE_BYTES
      );
      if (normalized) {
        storedMimeType = normalized.contentType;
        storedSizeBytes = normalized.bytes;
        if (normalized.width > 0 && normalized.height > 0) {
          storedWidth = normalized.width;
          storedHeight = normalized.height;
        }
      }
    }

    if (parsed.data.isPublicCover) {
      await db.update(mediaAssets).set({ isPublicCover: false }).where(eq(mediaAssets.projectId, id));
    }

    let publicKey: string | null = null;
    const isLive = existing.visibility === 'public' && existing.publishState === 'published';
    if (isLive) {
      publicKey = `public-media/${id}/${parsed.data.assetId}`;
      await storage.copyObject(parsed.data.objectKey, publicKey);
    }

    const [created] = await db
      .insert(mediaAssets)
      .values({
        id: parsed.data.assetId,
        projectId: id,
        filename: parsed.data.filename,
        mimeType: storedMimeType,
        sizeBytes: storedSizeBytes,
        altText: parsed.data.altText,
        caption: parsed.data.caption,
        role: parsed.data.role,
        privateObjectKey: parsed.data.objectKey,
        publicObjectKey: publicKey,
        isPublicCover: parsed.data.isPublicCover,
        width: storedWidth,
        height: storedHeight,
        fitMode: parsed.data.fitMode,
        frameBg: parsed.data.frameBg,
      })
      .returning();

    if (isLive) {
      await refreshPublishedSnapshot(existing);
      await publishAndRevalidate(db, storage, [existing.slug]);
    }
    return reply.code(201).send(mapMedia(created!, storage));
  });

  app.get('/api/admin/projects/:id/github-media', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { branch, path: dirPath } = request.query as { branch?: string; path?: string };
    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    if (!existing.githubFullName) {
      return reply.code(400).send({ error: 'Project is not linked to a GitHub repository' });
    }
    const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    if (!owner?.githubInstallationId) {
      return reply.code(400).send({ error: 'GitHub App installation not configured' });
    }
    try {
      return await github.listRepoContents(
        owner.githubInstallationId,
        existing.githubFullName,
        dirPath ?? '',
        branch
      );
    } catch (err) {
      return reply.code(502).send({
        error: err instanceof Error ? err.message : 'Failed to list repository contents',
      });
    }
  });

  app.post('/api/admin/projects/:id/media/from-github', async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = importGitHubMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const [existing] = await db.select().from(projects).where(eq(projects.id, id));
    if (!existing) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    if (!existing.githubFullName) {
      return reply.code(400).send({ error: 'Project is not linked to a GitHub repository' });
    }
    const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    if (!owner?.githubInstallationId) {
      return reply.code(400).send({ error: 'GitHub App installation not configured' });
    }

    let downloaded: { buffer: Buffer; filename: string; mimeType: string };
    try {
      downloaded = await github.downloadRepoFile(
        owner.githubInstallationId,
        existing.githubFullName,
        parsed.data.path,
        parsed.data.branch
      );
    } catch (err) {
      return reply.code(502).send({
        error: err instanceof Error ? err.message : 'Failed to download image from GitHub',
      });
    }

    let finalBuffer = downloaded.buffer;
    let finalMimeType = downloaded.mimeType;
    let storedWidth: number | null = null;
    let storedHeight: number | null = null;

    try {
      const normalized = await normalizeImageBuffer(downloaded.buffer);
      finalBuffer = normalized.buffer;
      if (normalized.changed) {
        finalMimeType = normalized.contentType;
      }
      if (normalized.outputWidth > 0 && normalized.outputHeight > 0) {
        storedWidth = normalized.outputWidth;
        storedHeight = normalized.outputHeight;
      }
    } catch {
      // Keep original downloaded bytes if sharp cannot inspect or resize.
    }

    const assetId = crypto.randomUUID();
    const privateObjectKey = `private-media/${id}/${assetId}`;
    await storage.uploadBuffer(
      privateObjectKey,
      finalBuffer,
      finalMimeType,
      'public, max-age=31536000, immutable'
    );

    if (parsed.data.isPublicCover) {
      await db.update(mediaAssets).set({ isPublicCover: false }).where(eq(mediaAssets.projectId, id));
    }

    let publicKey: string | null = null;
    const isLive = existing.visibility === 'public' && existing.publishState === 'published';
    if (isLive) {
      publicKey = `public-media/${id}/${assetId}`;
      await storage.copyObject(privateObjectKey, publicKey);
    }

    const [created] = await db
      .insert(mediaAssets)
      .values({
        id: assetId,
        projectId: id,
        filename: downloaded.filename,
        mimeType: finalMimeType,
        sizeBytes: finalBuffer.length,
        altText: parsed.data.altText,
        caption: parsed.data.caption,
        role: parsed.data.role,
        privateObjectKey,
        publicObjectKey: publicKey,
        isPublicCover: parsed.data.isPublicCover,
        width: storedWidth,
        height: storedHeight,
        fitMode: parsed.data.fitMode,
        frameBg: parsed.data.frameBg,
      })
      .returning();

    if (isLive) {
      await refreshPublishedSnapshot(existing);
      await publishAndRevalidate(db, storage, [existing.slug]);
    }
    return reply.code(201).send(mapMedia(created!, storage));
  });

  /**
   * Edits media metadata after upload. Metadata-only changes on a live project
   * refresh the frozen public snapshot so captions and cover flags go live
   * without a republish.
   */
  app.patch('/api/admin/projects/:id/media/:assetId', async (request, reply) => {
    const { id, assetId } = request.params as { id: string; assetId: string };
    const parsed = updateMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const [asset] = await db
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), eq(mediaAssets.projectId, id)));
    if (!asset) {
      return reply.code(404).send({ error: 'Media asset not found for this project' });
    }
    const [proj] = await db.select().from(projects).where(eq(projects.id, id));
    if (!proj) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const patch = parsed.data;
    if (patch.isPublicCover === true) {
      await db
        .update(mediaAssets)
        .set({ isPublicCover: false })
        .where(eq(mediaAssets.projectId, id));
    }

    const [updated] = await db
      .update(mediaAssets)
      .set(patch)
      .where(eq(mediaAssets.id, assetId))
      .returning();

    if (proj.visibility === 'public' && proj.publishState === 'published') {
      await refreshPublishedSnapshot(proj);
      await publishAndRevalidate(db, storage, [proj.slug]);
    }

    return mapMedia(updated!, storage);
  });

  /**
   * Rewrites the gallery order. The request must list every asset of the
   * project exactly once, which prevents a partial list from silently dropping
   * sort positions.
   */
  app.put('/api/admin/projects/:id/media/order', async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = reorderMediaSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const [proj] = await db.select().from(projects).where(eq(projects.id, id));
    if (!proj) {
      return reply.code(404).send({ error: 'Project not found' });
    }

    const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.projectId, id));
    if (assets.length === 0) {
      return reply.code(400).send({ error: 'This project has no media to reorder.' });
    }

    const requested = parsed.data.assetIds;
    const unique = new Set(requested);
    if (unique.size !== requested.length) {
      return reply.code(400).send({ error: 'assetIds must not contain duplicates.' });
    }
    const known = new Set(assets.map((asset) => asset.id));
    const unknown = requested.filter((assetId) => !known.has(assetId));
    if (unknown.length > 0) {
      return reply.code(400).send({ error: `Unknown asset ids for this project: ${unknown.join(', ')}` });
    }
    const missing = assets.filter((asset) => !unique.has(asset.id)).map((asset) => asset.id);
    if (missing.length > 0) {
      return reply.code(400).send({
        error: `assetIds must include every project asset. Missing: ${missing.join(', ')}`,
      });
    }

    for (const [index, assetId] of requested.entries()) {
      await db.update(mediaAssets).set({ sortOrder: index }).where(eq(mediaAssets.id, assetId));
    }

    if (proj.visibility === 'public' && proj.publishState === 'published') {
      await refreshPublishedSnapshot(proj);
      await publishAndRevalidate(db, storage, [proj.slug]);
    }

    return { ok: true, order: requested };
  });

  // --- Case-study sections ----------------------------------------------------

  app.post('/api/admin/projects/:id/sections', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [proj] = await db.select().from(projects).where(eq(projects.id, id));
    if (!proj) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    const parsed = createProjectSectionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const existing = await db
      .select({ sortOrder: projectSections.sortOrder })
      .from(projectSections)
      .where(eq(projectSections.projectId, id));
    const nextOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;

    const [created] = await db
      .insert(projectSections)
      .values({
        projectId: id,
        kind: parsed.data.kind,
        title: parsed.data.title,
        bodyMd: parsed.data.bodyMd,
        sortOrder: parsed.data.sortOrder ?? nextOrder,
      })
      .returning();

    return reply.code(201).send(mapSection(created!));
  });

  app.patch('/api/admin/sections/:sectionId', async (request, reply) => {
    const { sectionId } = request.params as { sectionId: string };
    const parsed = updateProjectSectionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    if (Object.keys(parsed.data).length === 0) {
      return reply.code(400).send({ error: 'Provide at least one field to update.' });
    }

    const [existing] = await db
      .select()
      .from(projectSections)
      .where(eq(projectSections.id, sectionId));
    if (!existing) {
      return reply.code(404).send({ error: 'Section not found' });
    }

    const [updated] = await db
      .update(projectSections)
      .set(parsed.data)
      .where(eq(projectSections.id, sectionId))
      .returning();
    return mapSection(updated!);
  });

  app.delete('/api/admin/sections/:sectionId', async (request, reply) => {
    const { sectionId } = request.params as { sectionId: string };
    const [existing] = await db
      .select()
      .from(projectSections)
      .where(eq(projectSections.id, sectionId));
    if (!existing) {
      return reply.code(404).send({ error: 'Section not found' });
    }
    await db.delete(projectSections).where(eq(projectSections.id, sectionId));
    return { ok: true, deleted: { id: existing.id, projectId: existing.projectId } };
  });

  // --- Case-study metrics -----------------------------------------------------

  app.post('/api/admin/projects/:id/metrics', async (request, reply) => {
    const { id } = request.params as { id: string };
    const [proj] = await db.select().from(projects).where(eq(projects.id, id));
    if (!proj) {
      return reply.code(404).send({ error: 'Project not found' });
    }
    const parsed = createProjectMetricSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const existing = await db
      .select({ sortOrder: projectMetrics.sortOrder })
      .from(projectMetrics)
      .where(eq(projectMetrics.projectId, id));
    const nextOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;

    const [created] = await db
      .insert(projectMetrics)
      .values({
        projectId: id,
        label: parsed.data.label,
        value: parsed.data.value,
        sortOrder: parsed.data.sortOrder ?? nextOrder,
      })
      .returning();

    return reply.code(201).send(mapMetric(created!));
  });

  app.patch('/api/admin/metrics/:metricId', async (request, reply) => {
    const { metricId } = request.params as { metricId: string };
    const parsed = updateProjectMetricSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    if (Object.keys(parsed.data).length === 0) {
      return reply.code(400).send({ error: 'Provide at least one field to update.' });
    }

    const [existing] = await db
      .select()
      .from(projectMetrics)
      .where(eq(projectMetrics.id, metricId));
    if (!existing) {
      return reply.code(404).send({ error: 'Metric not found' });
    }

    const [updated] = await db
      .update(projectMetrics)
      .set(parsed.data)
      .where(eq(projectMetrics.id, metricId))
      .returning();
    return mapMetric(updated!);
  });

  app.delete('/api/admin/metrics/:metricId', async (request, reply) => {
    const { metricId } = request.params as { metricId: string };
    const [existing] = await db
      .select()
      .from(projectMetrics)
      .where(eq(projectMetrics.id, metricId));
    if (!existing) {
      return reply.code(404).send({ error: 'Metric not found' });
    }
    await db.delete(projectMetrics).where(eq(projectMetrics.id, metricId));
    return { ok: true, deleted: { id: existing.id, projectId: existing.projectId } };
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
      if (proj.publishState === 'published') {
        await refreshPublishedSnapshot(proj);
      }
      await publishAndRevalidate(db, storage, [proj.slug]);
    }
    return { ok: true };
  });

  app.get('/api/admin/snapshots', async () => {
    const [rows, projectRows] = await Promise.all([
      db.select().from(backupSnapshots).orderBy(desc(backupSnapshots.createdAt)),
      db.select({ id: projects.id, title: projects.title, slug: projects.slug }).from(projects),
    ]);
    const byId = new Map(projectRows.map((p) => [p.id, p]));
    return rows.map<AdminSnapshotRowDTO>((row) => {
      const project = byId.get(row.projectId);
      return {
        ...mapSnapshot(row),
        projectTitle: project?.title ?? 'Unknown project',
        projectSlug: project?.slug ?? '',
      };
    });
  });

  app.get('/api/admin/media', async () => {
    const [rows, projectRows] = await Promise.all([
      db.select().from(mediaAssets).orderBy(desc(mediaAssets.createdAt)),
      db.select({ id: projects.id, title: projects.title, slug: projects.slug }).from(projects),
    ]);
    const byId = new Map(projectRows.map((p) => [p.id, p]));
    return rows.map<AdminMediaRowDTO>((row) => {
      const project = byId.get(row.projectId);
      return {
        ...mapMedia(row, storage),
        projectTitle: project?.title ?? 'Unknown project',
        projectSlug: project?.slug ?? '',
      };
    });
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
    const [project] = await db
      .select({ githubFullName: projects.githubFullName, slug: projects.slug })
      .from(projects)
      .where(eq(projects.id, snapshot.projectId));
    const filename = bundleFilename(
      project?.githubFullName ?? project?.slug ?? 'repository',
      snapshot.createdAt
    );
    const downloadUrl = await storage.createPresignedGetUrl(
      snapshot.bundleObjectKey,
      300,
      filename
    );
    return { downloadUrl, filename, expiresInSeconds: 300 };
  });

  /** Deletes one snapshot and its bundle. Pending snapshots are owned by the worker. */
  app.delete('/api/admin/snapshots/:snapshotId', async (request, reply) => {
    const { snapshotId } = request.params as { snapshotId: string };
    const [snapshot] = await db
      .select()
      .from(backupSnapshots)
      .where(eq(backupSnapshots.id, snapshotId));
    if (!snapshot) {
      return reply.code(404).send({ error: 'Snapshot not found' });
    }
    if (snapshot.status === 'pending') {
      return reply.code(409).send({
        error: 'Snapshot is still being written by the sync worker. Wait for it to complete or fail first.',
      });
    }

    if (snapshot.bundleObjectKey) {
      await storage.deleteObject(snapshot.bundleObjectKey).catch(() => undefined);
    }
    await db.delete(backupSnapshots).where(eq(backupSnapshots.id, snapshotId));

    return {
      ok: true,
      deleted: {
        id: snapshot.id,
        projectId: snapshot.projectId,
        status: snapshot.status,
        sizeBytes: snapshot.sizeBytes,
      },
    };
  });

  /**
   * Manually prunes snapshots. Defaults to failed rows only and `dryRun: true`,
   * because deleting completed backups is irreversible. `keepLatest` keeps the
   * newest N matching rows per project.
   */
  app.post('/api/admin/snapshots/prune', async (request, reply) => {
    const parsed = pruneSnapshotsSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { projectId, status, keepLatest, olderThanDays, dryRun } = parsed.data;

    const rows = projectId
      ? await db
          .select()
          .from(backupSnapshots)
          .where(eq(backupSnapshots.projectId, projectId))
          .orderBy(desc(backupSnapshots.createdAt))
      : await db.select().from(backupSnapshots).orderBy(desc(backupSnapshots.createdAt));

    const cutoff =
      olderThanDays === undefined ? null : Date.now() - olderThanDays * 24 * 60 * 60 * 1000;

    const matched = rows.filter((row) => {
      if (row.status === 'pending') return false;
      if (status !== 'all' && row.status !== status) return false;
      if (cutoff !== null && row.createdAt.getTime() >= cutoff) return false;
      return true;
    });

    const keptByProject = new Map<string, number>();
    const targets: typeof matched = [];
    for (const row of matched) {
      const kept = keptByProject.get(row.projectId) ?? 0;
      if (kept < keepLatest) {
        keptByProject.set(row.projectId, kept + 1);
        continue;
      }
      targets.push(row);
    }

    const bytesReclaimed = targets.reduce((sum, row) => sum + (row.sizeBytes ?? 0), 0);
    const summary = targets.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      status: row.status,
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt.toISOString(),
    }));

    if (!dryRun) {
      for (const row of targets) {
        if (row.bundleObjectKey) {
          await storage.deleteObject(row.bundleObjectKey).catch(() => undefined);
        }
        await db.delete(backupSnapshots).where(eq(backupSnapshots.id, row.id));
      }
    }

    return {
      dryRun,
      matched: matched.length,
      deletedCount: targets.length,
      bytesReclaimed,
      snapshots: summary,
    };
  });

  app.get('/api/admin/sync/queue', async () => worker.getQueueState());

  app.delete('/api/admin/sync/queue/:projectId', async (request, reply) => {
    const { projectId } = request.params as { projectId: string };
    const removed = worker.cancel(projectId);
    if (!removed) {
      return reply.code(404).send({
        error: 'Project is not queued. A job that is already running cannot be cancelled.',
      });
    }
    return { ok: true, projectId };
  });

  app.post('/api/admin/revalidate', async (request, reply) => {
    const parsed = revalidatePayloadSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const { slugs, paths, tags } = parsed.data;
    const selective = slugs.length > 0 || paths.length > 0 || tags.length > 0;

    // A selective purge leaves the stored manifest untouched; it only expires
    // the named routes/tags. A plain call keeps the original full rebuild.
    if (selective) {
      await triggerFrontendRevalidate({ slugs, paths, tags });
      return {
        ok: true,
        selective: true,
        revalidated: { slugs, paths, tags },
        note: 'The shared manifest entry points and the requested targets were purged. The public manifest JSON was not rebuilt.',
      };
    }

    await publishAndRevalidate(db, storage, []);
    return {
      ok: true,
      selective: false,
      revalidated: { slugs: [], paths: ['/', '/sitemap.xml'], tags: ['public-manifest'] },
    };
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

  // --- Secondary Offsite Backups (Backblaze B2) -------------------------------

  app.get('/api/admin/backups/offsite', async () => {
    const creds = readOffsiteCredentials();
    const [settings] = await db
      .select({
        exportDayOfMonth: siteSettings.exportDayOfMonth,
        lastExportAt: siteSettings.lastExportAt,
        lastExportStatus: siteSettings.lastExportStatus,
        lastExportFolder: siteSettings.lastExportFolder,
        lastExportError: siteSettings.lastExportError,
      })
      .from(siteSettings)
      .where(eq(siteSettings.id, 1));

    const dayOfMonth = settings?.exportDayOfMonth ?? 1;
    return {
      configured: creds.configured,
      scheduledEnabled: creds.scheduledEnabled,
      missingKeys: creds.missingKeys,
      bucket: creds.b2?.bucket ?? null,
      dayOfMonth,
      cronExpression: buildCronForDayOfMonth(dayOfMonth),
      timezone: creds.timezone ?? 'UTC',
      keepMonths: creds.keepMonths,
      latestPerRepo: creds.latestPerRepo,
      running: isExportRunning(),
      lastExportAt: settings?.lastExportAt ? settings.lastExportAt.toISOString() : null,
      lastExportStatus: settings?.lastExportStatus || null,
      lastExportFolder: settings?.lastExportFolder || null,
      lastExportError: settings?.lastExportError || null,
    };
  });

  app.patch('/api/admin/backups/offsite', async (request, reply) => {
    const parsed = z
      .object({ dayOfMonth: z.number().int().min(1).max(28) })
      .safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }

    const [updated] = await db
      .insert(siteSettings)
      .values({ id: 1, exportDayOfMonth: parsed.data.dayOfMonth, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.id,
        set: { exportDayOfMonth: parsed.data.dayOfMonth, updatedAt: new Date() },
      })
      .returning();

    rescheduleExportScheduler(db, storage, updated!.exportDayOfMonth);

    return {
      dayOfMonth: updated!.exportDayOfMonth,
      cronExpression: buildCronForDayOfMonth(updated!.exportDayOfMonth),
    };
  });

  app.post('/api/admin/backups/offsite/run', async (_request, reply) => {
    const creds = readOffsiteCredentials();
    if (!creds.configured) {
      return reply.code(400).send({
        error: `Offsite backup is not configured. Missing: ${creds.missingKeys.join(', ')}`,
      });
    }
    if (isExportRunning()) {
      return reply.code(409).send({ error: 'An offsite backup is already in progress.' });
    }
    const result = await executeOffsiteExport(db, storage, process.env, { manual: true });
    return result;
  });
}
