export interface RevalidateTargets {
  slugs?: string[];
  paths?: string[];
  tags?: string[];
}

/**
 * Asks the Next.js app to purge cached routes. The web route always purges the
 * public manifest tag, `/`, and `/sitemap.xml`; extra slugs/paths/tags let the
 * API purge a narrow target without rebuilding everything.
 */
export async function triggerFrontendRevalidate(
  targets: RevalidateTargets | string[] = {}
): Promise<void> {
  const webBaseUrl = (process.env.WEB_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const secret = process.env.REVALIDATE_SECRET ?? '';
  const payload: RevalidateTargets = Array.isArray(targets) ? { slugs: targets } : targets;

  const res = await fetch(`${webBaseUrl}/api/revalidate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-revalidate-secret': secret,
    },
    body: JSON.stringify({
      slugs: payload.slugs ?? [],
      paths: payload.paths ?? [],
      tags: payload.tags ?? [],
    }),
  });

  if (!res.ok) {
    throw new Error(`Frontend revalidation failed with status ${res.status}`);
  }
}
