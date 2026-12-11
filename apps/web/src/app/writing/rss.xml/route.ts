import { fetchPublicManifest } from '@/lib/api';

export const revalidate = 300;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function absoluteUrl(baseUrl: string, path: string): string {
  return new URL(path, `${baseUrl}/`).toString();
}

/**
 * RSS 2.0 feed for published notes.
 *
 * Only posts that already passed the public manifest publish gate are listed,
 * so drafts and private entries cannot leak through this route.
 */
export async function GET(): Promise<Response> {
  const baseUrl = (process.env.RP_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
  const { site, posts: allPosts } = await fetchPublicManifest();

  const posts = allPosts.filter((post) => post.kind !== 'notice');
  const sorted = [...posts].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );

  const items = sorted
    .map((post) => {
      const url = absoluteUrl(baseUrl, `/writing/${post.slug}`);
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${new Date(post.publishedAt).toUTCString()}</pubDate>`,
        post.summary ? `      <description>${escapeXml(post.summary)}</description>` : '',
        ...post.tags.map((tag) => `      <category>${escapeXml(tag)}</category>`),
        '    </item>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  const latest = sorted[0]?.publishedAt ?? site.updatedAt;
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(`${site.ownerName} — Writing`)}</title>`,
    `    <link>${escapeXml(absoluteUrl(baseUrl, '/writing'))}</link>`,
    `    <description>${escapeXml(site.tagline || 'Engineering notes and technical articles.')}</description>`,
    '    <language>en</language>',
    `    <lastBuildDate>${new Date(latest).toUTCString()}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(absoluteUrl(baseUrl, '/writing/rss.xml'))}" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter((line) => line !== '')
    .join('\n');

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
