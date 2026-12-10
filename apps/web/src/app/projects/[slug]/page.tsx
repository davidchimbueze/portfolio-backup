import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { DEFAULT_PROJECT_CATEGORY } from '@portfolio/shared';
import { ProjectPlate } from '@/components/ProjectPlate';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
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
  if (!project) return { title: 'Project not found' };

  const title = project.seoTitle || `${project.title} — ${manifest.site.ownerName}`;
  const description = project.seoDescription || project.tagline || project.summary;
  const image = project.coverMedia?.url || manifest.site.ogImageUrl;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      images: image ? [{ url: image }] : [],
    },
  };
}

const SECTION_LABELS: Record<string, string> = {
  problem: 'Problem',
  approach: 'Approach',
  architecture: 'Architecture',
  outcome: 'Outcome',
  custom: 'Note',
};

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const manifest = await fetchPublicManifest();
  const { site } = manifest;
  const idx = manifest.projects.findIndex((p) => p.slug === slug);
  if (idx === -1) notFound();

  const project = manifest.projects[idx]!;
  const galleryMedia = project.media.filter((asset) => asset.id !== project.coverMedia?.id);
  const nextProject = manifest.projects[(idx + 1) % manifest.projects.length] ?? null;
  const totalLangBytes = project.repoFacts
    ? Object.values(project.repoFacts.languages).reduce((a, b) => a + b, 0)
    : 0;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': project.repoUrl ? 'SoftwareSourceCode' : 'CreativeWork',
    name: project.title,
    description: project.tagline || project.summary,
    codeRepository: project.repoUrl ?? undefined,
    author: { '@type': 'Person', name: site.ownerName },
    dateModified: project.updatedAt,
  };

  const hasBody = project.sections.length > 0 || Boolean(project.contentMd);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <SiteHeader site={site} active="work" />

      <main id="main-content">
        <article>
          <header className="border-b border-rule">
            <div className="mx-auto max-w-[1280px] px-5 pt-8 sm:px-10 lg:px-20">
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                <Link href="/" className="transition-colors hover:text-accent">
                  Work
                </Link>
                <span aria-hidden="true">/</span>
                <span className="text-secondary">{project.category || DEFAULT_PROJECT_CATEGORY}</span>
              </nav>
              <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                Case study / {String(idx + 1).padStart(2, '0')}
              </p>
            </div>

            <div className="mx-auto max-w-[1280px] px-5 pb-10 sm:px-10 lg:px-20">
              <h1 className="mt-4 max-w-[18ch] font-display text-[clamp(3rem,7.4vw,5.6rem)] leading-[0.94] text-ink">
                {project.title}
              </h1>
              {(project.tagline || project.summary) && (
                <p className="mt-6 max-w-[56ch] text-lg leading-relaxed text-secondary">
                  {project.tagline || project.summary}
                </p>
              )}

              <dl className="mt-10 grid grid-cols-2 gap-x-8 gap-y-6 border-t border-rule pt-6 sm:grid-cols-4">
                <div>
                  <dt className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">Discipline</dt>
                  <dd className="mt-1.5 text-sm text-ink">{project.category || '—'}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">Scope</dt>
                  <dd className="mt-1.5 text-sm text-ink">
                    {project.role || (project.teamSize ? `Team of ${project.teamSize}` : 'Solo build')}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">Status</dt>
                  <dd className="mt-1.5 text-sm text-ink">
                    {project.status === 'paused' ? 'shipped · paused' : project.status.replace('_', ' ')}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">Source</dt>
                  <dd className="mt-1.5 text-sm">
                    {project.repoUrl ? (
                      <a
                        href={project.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent underline decoration-1 underline-offset-4 hover:text-accent-hover"
                      >
                        GitHub ↗
                      </a>
                    ) : (
                      <span className="text-muted">Private</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mx-auto max-w-[1280px] px-5 pb-12 sm:px-10 lg:px-20">
              <figure className="w-full overflow-hidden border border-rule">
                {project.coverMedia ? (
                  <a
                    href={project.coverMedia.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full"
                    title="Open full-resolution image"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={project.coverMedia.url}
                      alt={project.coverMedia.altText || `${project.title} cover`}
                      className={
                        project.coverMedia.mimeType === 'image/svg+xml'
                          ? 'mx-auto block h-auto w-full'
                          : 'mx-auto block h-auto max-w-full'
                      }
                    />
                  </a>
                ) : (
                  <div className="aspect-[1280/620] w-full">
                    <ProjectPlate project={project} />
                  </div>
                )}
              </figure>
              <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-muted">
                <span>{project.coverMedia?.caption || 'Schematic plate — not live data'}</span>
                <span className="flex items-center gap-4">
                  {project.coverMedia && (
                    <a
                      href={project.coverMedia.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-ink hover:text-accent"
                    >
                      Open full size ↗
                    </a>
                  )}
                  <span>{project.category || DEFAULT_PROJECT_CATEGORY}</span>
                </span>
              </figcaption>
            </div>
          </header>

          {project.metrics.length > 0 && (
            <section aria-label="Project results" className="border-b border-rule">
              <div
                className={`mx-auto grid max-w-[1280px] gap-8 px-5 py-12 sm:px-10 lg:px-20 ${
                  project.metrics.length === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
                }`}
              >
                {project.metrics.map((metric) => (
                  <div key={metric.id}>
                    <p className="font-display text-[clamp(2.6rem,4.6vw,3.6rem)] leading-none text-ink">
                      {metric.value}
                    </p>
                    <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                      {metric.label}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="mx-auto max-w-[1280px] px-5 sm:px-10 lg:px-20">
            {project.sections.length > 0 ? (
              <div>
                {project.sections.map((section, i) => (
                  <section
                    key={section.id}
                    className="grid gap-6 border-b border-rule py-12 md:grid-cols-[220px_minmax(0,1fr)] md:gap-16 md:py-16"
                  >
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent">
                        {String(i + 1).padStart(2, '0')} — {SECTION_LABELS[section.kind] ?? section.kind}
                      </p>
                    </div>
                    <div>
                      <h2 className="font-display text-[clamp(1.8rem,3vw,2.4rem)] leading-tight text-ink">
                        {section.title}
                      </h2>
                      <div className="editorial-copy mt-5 min-w-0">
                        <Markdown
                          remarkPlugins={[remarkGfm]}
                          rehypePlugins={[rehypeSanitize]}
                          components={{
                            table: ({ children }) => (
                              <div className="my-6 w-full overflow-x-auto border border-rule bg-surface">
                                <table className="w-max min-w-full border-collapse">{children}</table>
                              </div>
                            ),
                          }}
                        >
                          {section.bodyMd}
                        </Markdown>
                      </div>
                    </div>
                  </section>
                ))}
              </div>
            ) : project.contentMd ? (
              <section className="border-b border-rule py-12 md:py-16">
                <div className="editorial-copy max-w-[72ch]">
                  <Markdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeSanitize]}
                    components={{
                      table: ({ children }) => (
                        <div className="my-6 w-full overflow-x-auto border border-rule bg-surface">
                          <table className="w-max min-w-full border-collapse">{children}</table>
                        </div>
                      ),
                    }}
                  >
                    {project.contentMd}
                  </Markdown>
                </div>
              </section>
            ) : (
              <section className="border-b border-rule py-12 md:py-16">
                <div className="border border-rule bg-surface p-8">
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">Case study in progress</p>
                  <p className="mt-3 font-display text-2xl italic text-secondary">
                    The write-up for this project is not published yet.
                  </p>
                  <p className="mt-2 max-w-prose text-sm text-secondary">
                    The summary above is what exists today. Sections are added from the owner console.
                  </p>
                </div>
              </section>
            )}

            {/* Stack */}
            {(project.techStack.length > 0 || (project.repoFacts && totalLangBytes > 0)) && (
              <section aria-labelledby="stack-heading" className="grid gap-6 border-b border-rule py-12 md:grid-cols-[220px_minmax(0,1fr)] md:gap-16">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent">Stack</p>
                </div>
                <div>
                  <h2 id="stack-heading" className="font-display text-3xl leading-tight text-ink">
                    Tools, not badges.
                  </h2>
                  {project.techStack.length > 0 && (
                    <ul className="mt-6 grid gap-x-10 gap-y-3 sm:grid-cols-2" aria-label="Technologies used">
                      {project.techStack.map((tech) => (
                        <li key={tech} className="flex items-center justify-between border-b border-rule/70 pb-2 font-mono text-[10px] uppercase tracking-[0.1em] text-secondary">
                          <span>{tech}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {project.repoFacts && totalLangBytes > 0 && (
                    <div className="mt-8">
                      <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">
                        Language mix · from repo metadata
                      </p>
                      <div className="mt-3 flex h-2 w-full overflow-hidden border border-rule" aria-hidden="true">
                        {Object.entries(project.repoFacts.languages)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 5)
                          .map(([lang, bytes], i) => (
                            <span
                              key={lang}
                              className={i === 0 ? 'bg-accent' : i === 1 ? 'bg-ink' : i === 2 ? 'bg-open' : 'bg-muted'}
                              style={{ width: `${(bytes / totalLangBytes) * 100}%` }}
                            />
                          ))}
                      </div>
                      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-secondary">
                        {Object.entries(project.repoFacts.languages)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 5)
                          .map(([lang, bytes]) => (
                            <li key={lang}>
                              {lang} {Math.round((bytes / totalLangBytes) * 100)}%
                            </li>
                          ))}
                      </ul>
                      <p className="mt-4 font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">
                        ★ {project.repoFacts.stars} · forks {project.repoFacts.forks}
                        {project.repoFacts.license ? ` · ${project.repoFacts.license}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Media */}
            {galleryMedia.length > 0 && (
              <section
                aria-label="Project media"
                className="grid gap-6 border-b border-rule py-12 md:grid-cols-[220px_minmax(0,1fr)] md:gap-16"
              >
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent">Figures</p>
                </div>
                <div className="min-w-0 space-y-10">
                  {galleryMedia.map((asset) => (
                    <figure key={asset.id} className="min-w-0">
                      {asset.mimeType.startsWith('image/') ? (
                        <a
                          href={asset.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block w-full overflow-hidden border border-rule"
                          title="Open full-resolution image"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={asset.url}
                            alt={asset.altText || asset.filename}
                            className={
                              asset.mimeType === 'image/svg+xml'
                                ? 'mx-auto block h-auto w-full'
                                : 'mx-auto block h-auto max-w-full'
                            }
                          />
                        </a>
                      ) : (
                        <a
                          href={asset.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block border border-rule bg-surface p-5 font-mono text-[10px] uppercase tracking-[0.12em] text-accent"
                        >
                          {asset.filename} ↗
                        </a>
                      )}
                      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted">
                        <span>{asset.caption || asset.filename}</span>
                        {asset.mimeType.startsWith('image/') && (
                          <a
                            href={asset.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-ink hover:text-accent"
                          >
                            Open full size ↗
                          </a>
                        )}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </section>
            )}

            {/* Source */}
            <section className="grid gap-6 border-b border-rule py-12 md:grid-cols-[220px_minmax(0,1fr)] md:gap-16">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent">Source</p>
              </div>
              <div>
                <h2 className="font-display text-3xl leading-tight text-ink">
                  {project.repoUrl ? 'The code is public.' : 'The code is private.'}
                </h2>
                <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-secondary">
                  {project.repoUrl
                    ? 'Read the code, open an issue, or check the history.'
                    : 'This repository is not published. The write-up above is the public record.'}
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {project.repoUrl && (
                    <a
                      href={project.repoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center rounded-[2px] border border-rule px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
                    >
                      {project.repoUrl.replace('https://github.com/', 'github.com/')} ↗
                    </a>
                  )}
                  {project.liveUrl && (
                    <a
                      href={project.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center rounded-[2px] bg-ink px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-paper transition-colors hover:bg-accent"
                    >
                      Live deployment ↗
                    </a>
                  )}
                  {project.docsUrl && (
                    <a
                      href={project.docsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center rounded-[2px] border border-rule px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
                    >
                      Documentation ↗
                    </a>
                  )}
                  {project.demoVideoUrl && (
                    <a
                      href={project.demoVideoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center rounded-[2px] border border-rule px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
                    >
                      Demo ↗
                    </a>
                  )}
                </div>
                {!hasBody && (
                  <p className="mt-4 font-mono text-[8.5px] uppercase tracking-[0.14em] text-muted">
                    No long-form case study published
                  </p>
                )}
              </div>
            </section>
          </div>

          {nextProject && nextProject.id !== project.id && (
            <Link
              href={`/projects/${nextProject.slug}`}
              className="group block bg-ink text-paper transition-colors hover:bg-[#1c1915]"
            >
              <div className="mx-auto flex max-w-[1280px] flex-wrap items-end justify-between gap-6 px-5 py-12 sm:px-10 lg:px-20">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-paper/50">Next case study</p>
                  <p className="mt-3 font-display text-[clamp(2rem,4.2vw,3rem)] leading-none">
                    {nextProject.title}
                  </p>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent-soft transition-transform group-hover:translate-x-1">
                  Read case study →
                </span>
              </div>
            </Link>
          )}
        </article>
      </main>

      <SiteFooter site={site} />
    </>
  );
}
