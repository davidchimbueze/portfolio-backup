import { eq } from 'drizzle-orm';
import type { PublicMediaDTO, PublicProjectDTO, PublicSiteManifestDTO, SiteSettingsDTO } from '@portfolio/shared';
import type { Database } from '../db/index.js';
import { mediaAssets, projects, siteSettings } from '../db/schema.js';
import type { StorageClient } from './s3.js';
import { triggerFrontendRevalidate } from './revalidate.js';

export async function buildPublicManifest(db: Database, storage: StorageClient): Promise<PublicSiteManifestDTO> {
  const [settingsRow] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
  const publicProjects = await db.select().from(projects).where(eq(projects.visibility, 'public'));

  const site: SiteSettingsDTO = {
    ownerName: settingsRow?.ownerName ?? 'Portfolio Owner',
    headline: settingsRow?.headline ?? 'Software Engineer',
    bioMd: settingsRow?.bioMd ?? '',
    skills: settingsRow?.skills ?? [],
    contactLinks: settingsRow?.contactLinks ?? [],
    updatedAt: (settingsRow?.updatedAt ?? new Date()).toISOString(),
  };

  const projectDtos: PublicProjectDTO[] = [];
  for (const proj of publicProjects) {
    const assets = await db.select().from(mediaAssets).where(eq(mediaAssets.projectId, proj.id));
    const publicMedia: PublicMediaDTO[] = assets
      .filter((a) => Boolean(a.publicObjectKey))
      .map((a) => ({
        id: a.id,
        filename: a.filename,
        mimeType: a.mimeType,
        altText: a.altText,
        url: storage.getPublicUrl(a.publicObjectKey!),
        isPublicCover: a.isPublicCover,
      }));

    const coverMedia = publicMedia.find((m) => m.isPublicCover) ?? publicMedia[0] ?? null;

    projectDtos.push({
      id: proj.id,
      slug: proj.slug,
      title: proj.title,
      summary: proj.summary,
      contentMd: proj.contentMd,
      techStack: proj.techStack,
      repoUrl: `https://github.com/${proj.githubFullName}`,
      coverMedia,
      media: publicMedia,
      updatedAt: proj.updatedAt.toISOString(),
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    site,
    projects: projectDtos,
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
    await triggerFrontendRevalidate(affectedSlugs);
  } catch (err) {
    console.error('[revalidate] Failed to notify frontend:', err);
  }
}
