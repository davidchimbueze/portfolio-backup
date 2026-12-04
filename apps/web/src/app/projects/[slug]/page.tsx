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
  if (!project) return { title: 'Project Not Found' };

  const title = project.seoTitle || `${project.title} — ${manifest.site.ownerName}`;
  const description = project.seoDescription || project.tagline || project.summary;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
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
  const idx = manifest.projects.findIndex((p) => p.slug === slug);
  if (idx === -1) notFound();

  const project = manifest.projects[idx]!;
  const prevProject = idx > 0 ? manifest.projects[idx - 1] : null;
  const nextProject = idx < manifest.projects.length - 1 ? manifest.projects[idx + 1] : null;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': project.repoUrl ? 'SoftwareSourceCode' : 'CreativeWork',
    name: project.title,
    description: project.tagline || project.summary,
    codeRepository: project.repoUrl ?? undefined,
    author: { '@type': 'Person', name: manifest.site.ownerName },
    dateModified: project.updatedAt,
  };

  const totalLangBytes = project.repoFacts
    ? Object.values(project.repoFacts.languages).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <nav aria-label="Breadcrumb" className="mb-8 font-mono text-xs">
        <Link href="/" className="text-emerald-400 hover:underline">
          ← cd ~/portfolio
        </Link>
      </nav>

      <main id="main-content" className="space-y-10">
        <header className="border-b border-[#232834] pb-8">
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-gray-400">
            <span>{project.category}</span>
            <span>·</span>
            <span className="text-emerald-400">{project.status}</span>
            {project.role && (
              <>
                <span>·</span>
                <span>{project.role}</span>
              </>
            )}
            {(project.startedOn || project.endedOn) && (
              <>
                <span>·</span>
                <span>{[project.startedOn, project.endedOn || 'Present'].filter(Boolean).join(' → ')}</span>
              </>
            )}
          </div>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-gray-50 sm:text-4xl">
            {project.title}
          </h1>
          {(project.tagline || project.summary) && (
            <p className="mt-3 text-lg text-gray-300">{project.tagline || project.summary}</p>
          )}

          <div className="mt-6 flex flex-wrap gap-3 font-mono text-xs">
            {project.liveUrl && (
              <a
                href={project.liveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center rounded bg-emerald-500 px-3.5 py-2 font-semibold text-black hover:bg-emerald-400"
              >
                Live Deployment ↗
              </a>
            )}
            {project.repoUrl && (
              <a
                href={project.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center rounded border border-[#232834] bg-[#11141a] px-3.5 py-2 text-gray-200 hover:border-emerald-500/50"
              >
                Source Repository ↗
              </a>
            )}
            {project.demoVideoUrl && (
              <a
                href={project.demoVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center rounded border border-[#232834] bg-[#11141a] px-3.5 py-2 text-gray-200 hover:border-emerald-500/50"
              >
                Demo Video ↗
              </a>
            )}
            {project.docsUrl && (
              <a
                href={project.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center rounded border border-[#232834] bg-[#11141a] px-3.5 py-2 text-gray-200 hover:border-emerald-500/50"
              >
                Documentation ↗
              </a>
            )}
          </div>

          {project.techStack.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Technologies used">
              {project.techStack.map((tech) => (
                <li
                  key={tech}
                  className="rounded border border-[#232834] bg-[#11141a] px-2.5 py-1 font-mono text-xs text-gray-300"
                >
                  {tech}
                </li>
              ))}
            </ul>
          )}
        </header>

        {/* Metrics Strip */}
        {project.metrics.length > 0 && (
          <dl className="grid gap-4 sm:grid-cols-3">
            {project.metrics.map((m) => (
              <div key={m.id} className="rounded-lg border border-[#232834] bg-[#11141a] p-4">
                <dt className="font-mono text-[11px] uppercase tracking-wider text-gray-400">
                  {m.label}
                </dt>
                <dd className="mt-1 font-mono text-2xl font-bold text-emerald-400">{m.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {/* Repo Facts */}
        {project.repoFacts && totalLangBytes > 0 && (
          <section className="rounded-lg border border-[#232834] bg-[#11141a] p-4 font-mono text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-gray-400">
              <span>github.telemetry</span>
              <span>
                ★ {project.repoFacts.stars} · forks {project.repoFacts.forks}
                {project.repoFacts.license ? ` · ${project.repoFacts.license}` : ''}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-gray-300">
              {Object.entries(project.repoFacts.languages)
                .slice(0, 5)
                .map(([lang, bytes]) => (
                  <span key={lang}>
                    {lang} {Math.round((bytes / totalLangBytes) * 100)}%
                  </span>
                ))}
            </div>
          </section>
        )}

        {/* Media Gallery */}
        {project.media.length > 0 && (
          <section aria-label="Project media" className="grid gap-6 sm:grid-cols-2">
            {project.media.map((asset) => (
              <figure key={asset.id} className="overflow-hidden rounded-lg border border-[#232834] bg-[#11141a]">
                {asset.mimeType.startsWith('image/') ? (
                  <div className="relative aspect-video w-full bg-[#090b0e]">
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
                      className="font-mono text-emerald-400 hover:underline"
                    >
                      {asset.filename} ↗
                    </a>
                  </div>
                )}
                {asset.caption && (
                  <figcaption className="border-t border-[#232834] px-3 py-2 font-mono text-xs text-gray-400">
                    {asset.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </section>
        )}

        {/* Structured Case Study Sections */}
        {project.sections.length > 0 ? (
          <div className="space-y-8">
            {project.sections.map((section) => (
              <section key={section.id} className="border-t border-[#232834] pt-6">
                <h2 className="font-mono text-sm font-semibold uppercase tracking-wider text-emerald-400">
                  {section.title}
                </h2>
                <div className="prose prose-invert mt-3 max-w-none text-gray-300">
                  <Markdown rehypePlugins={[rehypeSanitize]}>{section.bodyMd}</Markdown>
                </div>
              </section>
            ))}
          </div>
        ) : (
          project.contentMd && (
            <article className="prose prose-invert max-w-none text-gray-300">
              <Markdown rehypePlugins={[rehypeSanitize]}>{project.contentMd}</Markdown>
            </article>
          )
        )}

        {/* Prev / Next Navigation */}
        {(prevProject || nextProject) && (
          <nav
            aria-label="Project navigation"
            className="flex flex-wrap justify-between gap-4 border-t border-[#232834] pt-6 font-mono text-xs"
          >
            <div>
              {prevProject && (
                <Link href={`/projects/${prevProject.slug}`} className="text-gray-400 hover:text-emerald-400">
                  ← {prevProject.title}
                </Link>
              )}
            </div>
            <div>
              {nextProject && (
                <Link href={`/projects/${nextProject.slug}`} className="text-gray-400 hover:text-emerald-400">
                  {nextProject.title} →
                </Link>
              )}
            </div>
          </nav>
        )}
      </main>
    </div>
  );
}
