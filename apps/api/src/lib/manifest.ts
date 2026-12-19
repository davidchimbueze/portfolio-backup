import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import {
  resolvePublicLayout,
  type AvailabilityStatus,
  MediaFitMode,
  MediaFrameBg,
  MediaRole,
  ProjectMetricDTO,
  ProjectSectionDTO,
  ProjectStatus,
  PublicActivityItemDTO,
  PublicMediaDTO,
  PublicPostDTO,
  PublicProjectDTO,
  PublicSiteManifestDTO,
  SectionKind,
  SiteSettingsDTO,
} from '@portfolio/shared';
import type { Database } from '../db/index.js';
import {
  backupSnapshots,
  mediaAssets,
  posts,
  projectMetrics,
  projectSections,
  projects,
  repoMetadata,
  siteSettings,
} from '../db/schema.js';
import type { StorageClient } from './s3.js';
import { triggerFrontendRevalidate } from './revalidate.js';

export function buildPublicProjectFromRows(
  proj: typeof projects.$inferSelect,
  assets: Array<typeof mediaAssets.$inferSelect>,
  sections: Array<typeof projectSections.$inferSelect>,
  metrics: Array<typeof projectMetrics.$inferSelect>,
  meta: typeof repoMetadata.$inferSelect | undefined,
  storage: StorageClient
): PublicProjectDTO {
  const publicMedia: PublicMediaDTO[] = assets
    .filter((a) => Boolean(a.publicObjectKey))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((a) => ({
      id: a.id,
      filename: a.filename,
      mimeType: a.mimeType,
      altText: a.altText,
      caption: a.caption,
      role: (a.role as MediaRole) ?? 'gallery',
      url: storage.getPublicUrl(a.publicObjectKey!),
      isPublicCover: a.isPublicCover,
      width: a.width ?? null,
      height: a.height ?? null,
      fitMode: (a.fitMode as MediaFitMode) ?? 'auto',
      frameBg: (a.frameBg as MediaFrameBg) ?? 'auto',
    }));

  const coverMedia = publicMedia.find((m) => m.isPublicCover) ?? publicMedia[0] ?? null;

  const sectionDtos: ProjectSectionDTO[] = sections
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s) => ({
      id: s.id,
      kind: s.kind as SectionKind,
      title: s.title,
      bodyMd: s.bodyMd,
      sortOrder: s.sortOrder,
    }));

  const metricDtos: ProjectMetricDTO[] = metrics
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((m) => ({
      id: m.id,
      label: m.label,
      value: m.value,
      sortOrder: m.sortOrder,
    }));

  return {
    id: proj.id,
    slug: proj.slug,
    title: proj.title,
    tagline: proj.tagline,
    summary: proj.summary,
    contentMd: proj.contentMd,
    category: proj.category,
    status: (proj.status as ProjectStatus) ?? 'shipped',
    role: proj.role,
    teamSize: proj.teamSize,
    startedOn: proj.startedOn,
    endedOn: proj.endedOn,
    featured: proj.featured,
    homeMetricsLimit: proj.homeMetricsLimit,
    sortOrder: proj.sortOrder,
    techStack: proj.techStack,
    liveUrl: proj.liveUrl || null,
    demoVideoUrl: proj.demoVideoUrl || null,
    docsUrl: proj.docsUrl || null,
    // Privacy fix: never expose private repo URLs unless explicitly opted in.
    // Manual case studies have no GitHub repository, so they always return null.
    repoUrl:
      proj.showRepoLink && proj.githubFullName
        ? `https://github.com/${proj.githubFullName}`
        : null,
    seoTitle: proj.seoTitle || proj.title,
    seoDescription: proj.seoDescription || proj.summary,
    coverMedia,
    media: publicMedia,
    sections: sectionDtos,
    metrics: metricDtos,
    repoFacts: meta
      ? {
          languages: meta.languages,
          stars: meta.stars,
          forks: meta.forks,
          license: meta.license,
          pushedAt: meta.pushedAt,
        }
      : null,
    updatedAt: proj.updatedAt.toISOString(),
  };
}

export async function buildPublicManifest(db: Database, storage: StorageClient): Promise<PublicSiteManifestDTO> {
  const [settingsRow] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
  // Public output only ever contains projects the owner has explicitly published.
  // `visibility` alone is not enough: a project can be marked public while still draft,
  // and draft work must never leak to the public site. The query enforces this in SQL;
  // the filter below is a second guard so a future query change cannot leak drafts.
  const publicProjects = (
    await db
      .select()
      .from(projects)
      .where(and(eq(projects.visibility, 'public'), eq(projects.publishState, 'published')))
      .orderBy(asc(projects.sortOrder), desc(projects.updatedAt))
  ).filter((p) => p.visibility === 'public' && p.publishState === 'published');

  const site: SiteSettingsDTO = {
    ownerName: settingsRow?.ownerName ?? 'Portfolio Owner',
    headline: settingsRow?.headline ?? 'Software Engineer',
    heroTitle: settingsRow?.heroTitle ?? 'Intelligence, built for the real world.',
    tagline: settingsRow?.tagline ?? '',
    bioMd: settingsRow?.bioMd ?? '',
    showBio: settingsRow?.showBio ?? true,
    location: settingsRow?.location ?? '',
    timezone: settingsRow?.timezone ?? '',
    availabilityStatus: (settingsRow?.availabilityStatus as AvailabilityStatus) ?? 'open',
    availabilityNote: settingsRow?.availabilityNote ?? '',
    emailPublic: settingsRow?.emailPublic ?? '',
    bookingUrl: settingsRow?.bookingUrl ?? '',
    skills: settingsRow?.skills ?? [],
    contactLinks: settingsRow?.contactLinks ?? [],
    seoTitle: settingsRow?.seoTitle ?? '',
    seoDescription: settingsRow?.seoDescription ?? '',
    themeAccent: settingsRow?.themeAccent ?? '#C13822',
    themeAccentHover: settingsRow?.themeAccentHover ?? '#C9351F',
    avatarUrl: settingsRow?.avatarObjectKey ? storage.getPublicUrl(settingsRow.avatarObjectKey) : '',
    resumeUrl: settingsRow?.resumeObjectKey ? storage.getPublicUrl(settingsRow.resumeObjectKey) : '',
    ogImageUrl: settingsRow?.ogImageObjectKey ? storage.getPublicUrl(settingsRow.ogImageObjectKey) : '',
    publicLayout: resolvePublicLayout(settingsRow?.publicLayout),
    updatedAt: (settingsRow?.updatedAt ?? new Date()).toISOString(),
  };

  let projectDtos: PublicProjectDTO[] = [];
  let recentActivity: PublicActivityItemDTO[] = [];

  if (publicProjects.length > 0) {
    const projectIds = publicProjects.map((p) => p.id);
    const [allAssets, allSections, allMetrics, allMeta, recentSnaps] = await Promise.all([
      db.select().from(mediaAssets).where(inArray(mediaAssets.projectId, projectIds)),
      db.select().from(projectSections).where(inArray(projectSections.projectId, projectIds)),
      db.select().from(projectMetrics).where(inArray(projectMetrics.projectId, projectIds)),
      db.select().from(repoMetadata).where(inArray(repoMetadata.projectId, projectIds)),
      db
        .select()
        .from(backupSnapshots)
        .where(inArray(backupSnapshots.projectId, projectIds))
        .orderBy(desc(backupSnapshots.createdAt))
        .limit(15),
    ]);

    const projMap = new Map(publicProjects.map((p) => [p.id, p]));
    projectDtos = publicProjects.map((proj) => {
      if (proj.publishState === 'published' && proj.publishedSnapshot) {
        return proj.publishedSnapshot;
      }
      return buildPublicProjectFromRows(
        proj,
        allAssets.filter((a) => a.projectId === proj.id),
        allSections.filter((s) => s.projectId === proj.id),
        allMetrics.filter((m) => m.projectId === proj.id),
        allMeta.find((m) => m.projectId === proj.id),
        storage
      );
    });

    recentActivity = recentSnaps
      .filter((s) => s.status === 'completed')
      .map((s) => {
        const p = projMap.get(s.projectId);
        return {
          projectSlug: p?.slug ?? '',
          projectTitle: p?.title ?? '',
          branchRefs: s.branchRefs,
          createdAt: s.createdAt.toISOString(),
        };
      })
      .filter((a) => Boolean(a.projectSlug));
  }

  const publishedPosts = await db
    .select()
    .from(posts)
    .where(eq(posts.published, true))
    .orderBy(desc(posts.publishedAt), desc(posts.updatedAt));

  const postDtos: PublicPostDTO[] = publishedPosts.map((post) => ({
    id: post.id,
    slug: post.slug,
    title: post.title,
    summary: post.summary,
    contentMd: post.contentMd,
    tags: post.tags,
    kind: (post.kind as PublicPostDTO['kind']) ?? 'note',
    noticeEnabled: post.noticeEnabled,
    publishedAt: (post.publishedAt ?? post.createdAt).toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  }));

  return {
    generatedAt: new Date().toISOString(),
    site,
    projects: projectDtos,
    posts: postDtos,
    recentActivity,
  };
}

export async function publishAndRevalidate(
  db: Database,
  storage: StorageClient,
  affectedSlugs: string[] = []
): Promise<void> {
  const manifest = await buildPublicManifest(db, storage);
  await storage.publishPublicManifest(manifest);
  try {
    await triggerFrontendRevalidate({ slugs: affectedSlugs });
  } catch (err) {
    console.error('[revalidate] Failed to notify frontend:', err);
  }
}
