import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import { fetchPublicManifest } from '@/lib/api';

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const manifest = await fetchPublicManifest();
  const project = manifest.projects.find((p) => p.slug === slug);
  if (!project) {
    return { title: 'Project Not Found' };
  }
  return {
    title: `${project.title} — ${manifest.site.ownerName}`,
    description: project.summary,
    openGraph: {
      title: project.title,
      description: project.summary,
      type: 'article',
      images: project.coverMedia ? [{ url: project.coverMedia.url }] : [],
    },
  };
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const manifest = await fetchPublicManifest();
  const project = manifest.projects.find((p) => p.slug === slug);
  if (!project) {
    notFound();
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: project.title,
    description: project.summary,
    author: {
      '@type': 'Person',
      name: manifest.site.ownerName,
    },
    dateModified: project.updatedAt,
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="Breadcrumb" className="mb-6 text-sm">
        <Link href="/" className="text-blue-700 hover:underline">
          ← Back to portfolio
        </Link>
      </nav>

      <main id="main-content">
        <header className="border-b border-gray-200 pb-6">
          <h1 className="text-3xl font-bold text-gray-900">{project.title}</h1>
          {project.summary && <p className="mt-2 text-base text-gray-700">{project.summary}</p>}
          {project.repoUrl && (
            <p className="mt-3 text-sm">
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-blue-700 hover:underline"
              >
                View Repository
              </a>
            </p>
          )}
          {project.techStack.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Technologies used">
              {project.techStack.map((tech) => (
                <li
                  key={tech}
                  className="rounded bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700"
                >
                  {tech}
                </li>
              ))}
            </ul>
          )}
        </header>

        {project.media.length > 0 && (
          <section aria-label="Project media" className="mt-8 grid gap-4 sm:grid-cols-2">
            {project.media.map((asset) => (
              <figure key={asset.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                {asset.mimeType.startsWith('image/') ? (
                  <div className="relative aspect-video w-full bg-gray-100">
                    <Image
                      src={asset.url}
                      alt={asset.altText || asset.filename}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="p-4 text-sm">
                    <a
                      href={asset.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-blue-700 hover:underline"
                    >
                      {asset.filename}
                    </a>
                  </div>
                )}
              </figure>
            ))}
          </section>
        )}

        {project.contentMd && (
          <article className="prose prose-gray mt-8 max-w-none text-gray-800">
            <Markdown rehypePlugins={[rehypeSanitize]}>{project.contentMd}</Markdown>
          </article>
        )}
      </main>
    </div>
  );
}
