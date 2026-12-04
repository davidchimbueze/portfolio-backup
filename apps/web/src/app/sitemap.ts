import type { MetadataRoute } from 'next';
import { fetchPublicManifest } from '@/lib/api';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.RP_ORIGIN ?? 'http://localhost:3000').replace(/\/$/, '');
  const manifest = await fetchPublicManifest();

  const projectEntries: MetadataRoute.Sitemap = manifest.projects.map((project) => ({
    url: `${baseUrl}/projects/${project.slug}`,
    lastModified: new Date(project.updatedAt),
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const postEntries: MetadataRoute.Sitemap = manifest.posts.map((post) => ({
    url: `${baseUrl}/writing/${post.slug}`,
    lastModified: new Date(post.updatedAt),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  return [
    {
      url: baseUrl,
      lastModified: new Date(manifest.site.updatedAt),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/writing`,
      lastModified: new Date(manifest.site.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    ...projectEntries,
    ...postEntries,
  ];
}
