import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/index.js';
import { mediaAssets, ownerAuth, projectSections, projects, repoMetadata } from '../db/schema.js';
import type { GitHubAppClient } from './github.js';
import type { StorageClient } from './s3.js';

export function formatRepoTitle(repoFullName: string): string {
  const name = repoFullName.split('/')[1] ?? repoFullName;
  return name
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function detectStackFromManifests(
  manifests: Record<string, string>,
  languages: Record<string, number>
): string[] {
  const stack = new Set<string>();

  for (const lang of Object.keys(languages).slice(0, 5)) {
    stack.add(lang);
  }

  const pkgRaw = manifests['package.json'];
  if (pkgRaw) {
    try {
      const pkg = JSON.parse(pkgRaw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      const map: Record<string, string> = {
        next: 'Next.js',
        react: 'React',
        fastify: 'Fastify',
        express: 'Express',
        'drizzle-orm': 'Drizzle ORM',
        prisma: 'Prisma',
        tailwindcss: 'Tailwind CSS',
        typescript: 'TypeScript',
        zod: 'Zod',
        vitest: 'Vitest',
        '@playwright/test': 'Playwright',
        postgres: 'PostgreSQL',
        pg: 'PostgreSQL',
      };
      for (const [dep, label] of Object.entries(map)) {
        if (deps[dep]) stack.add(label);
      }
    } catch {
      // Ignore malformed package.json
    }
  }

  const pyRaw = (manifests['requirements.txt'] ?? '') + '\n' + (manifests['pyproject.toml'] ?? '');
  if (pyRaw.trim()) {
    if (/fastapi/i.test(pyRaw)) stack.add('FastAPI');
    if (/django/i.test(pyRaw)) stack.add('Django');
    if (/pytorch|torch/i.test(pyRaw)) stack.add('PyTorch');
  }

  if (manifests['go.mod']) stack.add('Go');
  if (manifests['Cargo.toml']) stack.add('Rust');
  if (manifests['Dockerfile']) stack.add('Docker');

  return Array.from(stack).slice(0, 12);
}

/** Strips shields.io / badge markdown lines and returns cleaned markdown + extracted image URLs. */
export function cleanReadmeMarkdown(readmeMd: string): { cleanedMd: string; imageUrls: string[] } {
  const lines = readmeMd.split(/\r?\n/);
  const kept: string[] = [];
  const imageUrls: string[] = [];

  for (const line of lines) {
    // Drop standalone badge lines
    if (/^\s*(\[!\[[^\]]*\]\([^)]+\)\]\([^)]+\)|!\[[^\]]*\]\(https?:\/\/img\.shields\.io[^)]+\))\s*$/.test(line)) {
      continue;
    }
    const imgMatches = line.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g);
    for (const m of imgMatches) {
      const url = m[1];
      if (url && !url.includes('img.shields.io')) {
        imageUrls.push(url);
      }
    }
    kept.push(line);
  }

  return {
    cleanedMd: kept.join('\n').trim(),
    imageUrls: Array.from(new Set(imageUrls)).slice(0, 5),
  };
}

export async function runSmartImport(
  db: Database,
  github: GitHubAppClient,
  storage: StorageClient,
  projectId: string
): Promise<void> {
  const [proj] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!proj) return;

  const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
  if (!owner?.githubInstallationId) return;

  const data = await github.fetchRepoDetailsAndFiles(owner.githubInstallationId, proj.githubFullName);
  const detectedStack = detectStackFromManifests(data.manifests, data.languages);
  const { cleanedMd, imageUrls } = cleanReadmeMarkdown(data.readmeMd);

  await db
    .insert(repoMetadata)
    .values({
      projectId,
      description: data.description,
      homepage: data.homepage,
      topics: data.topics,
      languages: data.languages,
      stars: data.stars,
      forks: data.forks,
      license: data.license,
      isPrivate: data.isPrivate,
      repoCreatedAt: data.createdAt,
      pushedAt: data.pushedAt,
      readmeMd: cleanedMd,
      detectedStack,
      fetchedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: repoMetadata.projectId,
      set: {
        description: data.description,
        homepage: data.homepage,
        topics: data.topics,
        languages: data.languages,
        stars: data.stars,
        forks: data.forks,
        license: data.license,
        isPrivate: data.isPrivate,
        repoCreatedAt: data.createdAt,
        pushedAt: data.pushedAt,
        readmeMd: cleanedMd,
        detectedStack,
        fetchedAt: new Date(),
      },
    });

  const locked = new Set(proj.lockedFields);
  const updates: Partial<typeof projects.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (!locked.has('title') && (!proj.title || proj.title === proj.githubFullName.split('/')[1])) {
    updates.title = formatRepoTitle(proj.githubFullName);
  }
  if (!locked.has('tagline') && !proj.tagline && data.description) {
    updates.tagline = data.description.slice(0, 240);
  }
  if (!locked.has('summary') && !proj.summary && data.description) {
    updates.summary = data.description.slice(0, 500);
  }
  if (!locked.has('techStack') && proj.techStack.length === 0 && detectedStack.length > 0) {
    updates.techStack = detectedStack;
  }
  if (!locked.has('liveUrl') && !proj.liveUrl && data.homepage) {
    updates.liveUrl = data.homepage;
  }
  if (!locked.has('startedOn') && !proj.startedOn && data.createdAt) {
    updates.startedOn = data.createdAt.slice(0, 7);
  }
  if (!locked.has('showRepoLink')) {
    updates.showRepoLink = !data.isPrivate;
  }
  if (!locked.has('contentMd') && !proj.contentMd && cleanedMd) {
    updates.contentMd = cleanedMd;
  }

  await db.update(projects).set(updates).where(eq(projects.id, projectId));

  // Create default Overview section if project has no sections yet
  const existingSections = await db
    .select()
    .from(projectSections)
    .where(eq(projectSections.projectId, projectId));
  if (existingSections.length === 0 && cleanedMd) {
    await db.insert(projectSections).values({
      projectId,
      kind: 'custom',
      title: 'Overview',
      bodyMd: cleanedMd,
      sortOrder: 0,
    });
  }

  // Download README images into private-media so they survive GitHub account loss
  const existingAssets = await db.select().from(mediaAssets).where(eq(mediaAssets.projectId, projectId));
  if (existingAssets.length === 0 && imageUrls.length > 0) {
    let idx = 0;
    for (const rawUrl of imageUrls) {
      try {
        const resolvedUrl = rawUrl.startsWith('http')
          ? rawUrl
          : `https://raw.githubusercontent.com/${proj.githubFullName}/${data.defaultBranch}/${rawUrl.replace(/^\.?\//, '')}`;
        const imgRes = await fetch(resolvedUrl, {
          headers: resolvedUrl.includes('githubusercontent.com')
            ? { Authorization: `token ${data.token}` }
            : undefined,
        });
        if (!imgRes.ok) continue;
        const mimeType = imgRes.headers.get('content-type')?.split(';')[0] ?? 'image/png';
        if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/svg+xml'].includes(mimeType)) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length === 0 || buf.length > 10_485_760) continue;

        const assetId = crypto.randomUUID();
        const tmpFile = path.join('/tmp', `import-${assetId}`);
        await fs.writeFile(tmpFile, buf);
        const privateKey = `private-media/${projectId}/${assetId}`;
        try {
          await storage.uploadFile(privateKey, tmpFile, mimeType);
        } finally {
          await fs.rm(tmpFile, { force: true });
        }

        const filename = path.basename(rawUrl.split('?')[0] ?? 'readme-image.png') || 'readme-image.png';
        await db.insert(mediaAssets).values({
          id: assetId,
          projectId,
          filename,
          mimeType,
          sizeBytes: buf.length,
          altText: `${proj.title} screenshot`,
          role: idx === 0 ? 'cover' : 'gallery',
          sortOrder: idx,
          privateObjectKey: privateKey,
          publicObjectKey: null,
          isPublicCover: idx === 0,
        });
        idx++;
      } catch {
        // Non-fatal: skip broken README images
      }
    }
  }
}
