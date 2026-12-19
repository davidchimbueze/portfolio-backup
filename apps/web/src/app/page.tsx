import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { ContactTrigger } from '@/components/ContactTrigger';
import { MediaFrame } from '@/components/MediaFrame';
import { ProjectIndex } from '@/components/ProjectIndex';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { fetchPublicManifest } from '@/lib/api';
import {
  DEFAULT_PROJECT_CATEGORY,
  resolvePublicLayout,
  type PublicProjectDTO,
  type PublicSectionConfig,
  type SiteSettingsDTO,
} from '@portfolio/shared';

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await fetchPublicManifest();
  const title = site.seoTitle || `${site.ownerName} — ${site.headline}`;
  const description = site.seoDescription || site.tagline || site.headline;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: site.ogImageUrl ? [{ url: site.ogImageUrl }] : [],
    },
  };
}

export default async function HomePage() {
  const manifest = await fetchPublicManifest();
  const { site, projects, posts: allPosts } = manifest;
  const posts = allPosts.filter((post) => post.kind !== 'notice');

  const layout = resolvePublicLayout(site.publicLayout);
  const workCfg = layout.sections.find((s) => s.id === 'work');
  const featured = projects.find((p) => p.featured) ?? projects[0] ?? null;
  const remainderLimit = workCfg?.itemLimit ?? 3;
  const remainder =
    remainderLimit > 0
      ? projects.filter((p) => p.id !== featured?.id).slice(0, remainderLimit)
      : [];
  const stack = deriveStack(projects);
  const availability = availabilityLabel(site);

  const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.ownerName,
    jobTitle: site.headline,
    url: site.contactLinks[0]?.url,
    knowsAbout: site.skills.length > 0 ? site.skills : stack,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />
      <SiteHeader site={site} active="work" />

      <main id="main-content">
        {(() => {
          const heroEnabled = layout.sections.some((s) => s.id === 'hero' && s.enabled);
          let sectionCounter = heroEnabled ? 1 : 0;
          const nextNumber = () => {
            sectionCounter += 1;
            return String(sectionCounter).padStart(2, '0');
          };

          const renderSection = (section: PublicSectionConfig) => {
            switch (section.id) {
              case 'hero': {
                const showPortrait = section.showPortrait ?? true;
                return (
                  <section key="hero" aria-labelledby="hero-heading" className="border-b border-rule">
                    <div
                      className={`mx-auto grid max-w-[1280px] gap-12 px-5 py-14 sm:px-10 lg:gap-20 lg:px-20 lg:py-20 ${
                        showPortrait ? 'lg:grid-cols-[minmax(0,1fr)_380px]' : ''
                      }`}
                    >
                      <div className="flex flex-col justify-center">
                        <p className="flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                          <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                          {site.headline}
                        </p>
                        <h1
                          id="hero-heading"
                          className="mt-5 font-display text-[clamp(2.9rem,6.2vw,4.6rem)] leading-[0.96] text-ink"
                        >
                          {site.heroTitle || 'Intelligence, built for the real world.'}
                        </h1>
                        <p className="mt-7 max-w-[46ch] text-[1.05rem] leading-relaxed text-secondary">
                          {site.tagline ||
                            'I build AI and software that has to work outside the notebook — forecasting models, agent tooling, and privacy-first infrastructure.'}
                        </p>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                          <Link
                            href={section.primaryCtaHref || '#work'}
                            className="inline-flex min-h-[46px] items-center rounded-[2px] border border-accent bg-accent px-6 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-surface transition-colors hover:bg-accent-hover hover:text-[var(--color-accent-hover-text,#fffdf8)] focus-visible:bg-accent-press"
                          >
                            {section.primaryCtaLabel || 'View selected work'}
                          </Link>
                          {(section.showSecondaryCta ?? true) && featured && (
                            <Link
                              href={`/projects/${featured.slug}`}
                              className="inline-flex min-h-[46px] items-center gap-2 border border-rule px-6 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
                            >
                              {section.secondaryCtaLabel || 'Read the case study'} <span aria-hidden="true">↗</span>
                            </Link>
                          )}
                        </div>

                        {(section.showAvailability ?? true) && (
                          <p className="mt-9 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                site.availabilityStatus === 'unavailable' ? 'bg-muted' : 'bg-open'
                              }`}
                              aria-hidden="true"
                            />
                            {availability}
                          </p>
                        )}
                      </div>

                      {showPortrait && (
                        <figure className="relative aspect-[4/5] w-full max-w-[380px] overflow-hidden border border-rule bg-[linear-gradient(158deg,#f0e7d6_0%,#e6dbc8_46%,#d9cbb4_100%)]">
                          <CornerTicks />
                          {site.avatarUrl ? (
                            <Image
                              src={site.avatarUrl}
                              alt={`Portrait of ${site.ownerName}`}
                              fill
                              priority
                              sizes="(min-width: 1024px) 380px, 100vw"
                              className="object-cover"
                            />
                          ) : (
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center">
                              <span className="font-display text-[1.6rem] italic leading-tight text-ink/45">
                                Your photograph
                              </span>
                              <span className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink/35">
                                4:5 portrait
                              </span>
                            </div>
                          )}
                        </figure>
                      )}
                    </div>
                  </section>
                );
              }

              case 'about': {
                if (site.showBio === false) return null;
                if (site.bioMd.trim().length === 0 && site.skills.length === 0) return null;
                return (
                  <section key="about" aria-labelledby="about-heading" className="border-b border-rule">
                    <div className="mx-auto grid max-w-[1280px] gap-8 px-5 py-14 sm:px-10 md:grid-cols-[220px_minmax(0,1fr)] md:gap-16 lg:px-20 lg:py-16">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                          {section.eyebrow || 'About'}
                        </p>
                        <h2 id="about-heading" className="mt-3 font-display text-3xl leading-tight text-ink">
                          {section.heading?.trim() || site.ownerName}
                        </h2>
                        {site.location && (
                          <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">
                            {site.location}
                          </p>
                        )}
                      </div>
                      <div className="min-w-0 space-y-6">
                        {site.bioMd.trim().length > 0 && (
                          <div className="editorial-copy max-w-[68ch]">
                            <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                              {site.bioMd}
                            </Markdown>
                          </div>
                        )}
                        {(section.showSkills ?? true) && site.skills.length > 0 && (
                          <ul aria-label="Core skills" className="flex flex-wrap gap-1.5">
                            {site.skills.map((skill) => (
                              <li
                                key={skill}
                                className="border border-rule px-2.5 py-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-secondary"
                              >
                                {skill}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </section>
                );
              }

              case 'work': {
                const num = nextNumber();
                const workHeading = section.heading?.trim();
                return (
                  <section
                    key="work"
                    id="work"
                    aria-labelledby={workHeading ? 'work-heading' : undefined}
                    aria-label={workHeading ? undefined : section.eyebrow || 'Selected work'}
                    className="border-b border-rule"
                  >
                    <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
                      <div className="flex flex-wrap items-baseline justify-between gap-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                          {num} — {section.eyebrow || 'Selected work'}
                        </p>
                        <Link
                          href="#index"
                          className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink transition-colors hover:text-accent"
                        >
                          Full index ({projects.length}) →
                        </Link>
                      </div>
                      {workHeading && (
                        <h2 id="work-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
                          {workHeading}
                        </h2>
                      )}

                      {featured ? (
                        <>
                          <article
                            className={`mt-10 grid gap-8 ${
                              featured.coverMedia ? 'lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-10' : ''
                            }`}
                          >
                            <div className="flex flex-col">
                              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-accent">
                                01 / {featured.category || DEFAULT_PROJECT_CATEGORY}
                              </p>
                              <h3 className="mt-3 font-display text-[clamp(2rem,3.6vw,2.9rem)] leading-[1.02] text-ink">
                                <Link
                                  href={`/projects/${featured.slug}`}
                                  className="group inline-flex items-baseline gap-2 transition-colors hover:text-accent"
                                >
                                  <span>{featured.title}</span>
                                  <span
                                    aria-hidden="true"
                                    className="text-[0.65em] text-accent opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                                  >
                                    ↗
                                  </span>
                                </Link>
                              </h3>
                              <p className="mt-4 max-w-[54ch] text-[0.98rem] leading-relaxed text-secondary">
                                {featured.tagline || featured.summary || 'Case study in progress.'}
                              </p>

                              {featured.metrics.length > 0 && (() => {
                                const limit = featured.homeMetricsLimit ?? 3;
                                const visibleMetrics =
                                  limit === 0 ? featured.metrics : featured.metrics.slice(0, limit);
                                return (
                                  <dl className="mt-8 grid max-w-lg grid-cols-2 gap-x-6 gap-y-5 border-t border-rule pt-5 sm:grid-cols-3">
                                    {visibleMetrics.map((metric) => (
                                      <div key={metric.id}>
                                        <dt className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">
                                          {metric.label}
                                        </dt>
                                        <dd className="mt-1 font-display text-3xl leading-none text-ink">
                                          {metric.value}
                                        </dd>
                                      </div>
                                    ))}
                                  </dl>
                                );
                              })()}

                              {featured.techStack.length > 0 && (
                                <ul aria-label="Technologies used" className="mt-7 flex flex-wrap gap-1.5">
                                  {featured.techStack.slice(0, 6).map((tech) => (
                                    <li
                                      key={tech}
                                      className="border border-rule px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-secondary"
                                    >
                                      {tech}
                                    </li>
                                  ))}
                                </ul>
                              )}

                              <Link
                                href={`/projects/${featured.slug}`}
                                className="mt-8 inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink transition-colors hover:text-accent"
                              >
                                Read case study <span aria-hidden="true">↗</span>
                              </Link>
                            </div>

                            {featured.coverMedia && (
                              <Link href={`/projects/${featured.slug}`} className="group flex flex-col lg:self-center">
                                <MediaFrame media={featured.coverMedia} project={featured} slot="featured" hoverZoom />
                                <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.16em] text-muted">
                                  {featured.coverMedia.caption || featured.title}
                                </p>
                              </Link>
                            )}
                          </article>

                          {remainder.length > 0 && (
                            <div className="mt-14 grid gap-10 border-t border-rule pt-10 sm:grid-cols-2 lg:grid-cols-3">
                              {remainder.map((project, i) => (
                                <ProjectCard key={project.id} project={project} index={i + 2} />
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="mt-10 border border-rule bg-surface p-8">
                          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">No work published</p>
                          <p className="mt-3 font-display text-2xl italic text-secondary">
                            The index is being assembled.
                          </p>
                          <p className="mt-2 max-w-prose text-sm text-secondary">
                            Projects appear here once they are published from the owner console.
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                );
              }

              case 'index': {
                const num = nextNumber();
                return (
                  <section key="index" id="index" aria-labelledby="index-heading" className="border-b border-rule">
                    <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
                      <div className="flex flex-wrap items-baseline justify-between gap-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                          {num} — {section.eyebrow || 'Project index'}
                        </p>
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                          {projects.length} {projects.length === 1 ? 'repository' : 'repositories'}
                        </p>
                      </div>
                      {section.heading?.trim() && (
                        <h2 id="index-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
                          {section.heading.trim()}
                        </h2>
                      )}
                      <div className="mt-10">
                        <ProjectIndex projects={projects} />
                      </div>
                    </div>
                  </section>
                );
              }

              case 'writing': {
                if (posts.length === 0) return null;
                const num = nextNumber();
                const postsLimit = section.itemLimit ?? 4;
                return (
                  <section key="writing" aria-labelledby="writing-heading" className="border-b border-rule">
                    <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
                      <div className="flex flex-wrap items-baseline justify-between gap-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                          {num} — {section.eyebrow || 'Writing'}
                        </p>
                        <Link href="/writing" className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink hover:text-accent">
                          All notes ({posts.length}) →
                        </Link>
                      </div>
                      {section.heading?.trim() && (
                        <h2 id="writing-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
                          {section.heading.trim()}
                        </h2>
                      )}

                      <ul className="mt-10 divide-y divide-rule border-y border-rule">
                        {posts.slice(0, postsLimit).map((post) => (
                          <li key={post.id}>
                            <Link
                              href={`/writing/${post.slug}`}
                              className="group flex flex-wrap items-baseline justify-between gap-4 py-6"
                            >
                              <span className="font-display text-2xl text-ink transition-colors group-hover:text-accent">
                                {post.title}
                              </span>
                              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                                {formatDate(post.publishedAt)}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </section>
                );
              }

              case 'contact': {
                const num = nextNumber();
                return (
                  <section key="contact" aria-labelledby="contact-heading" className="border-b border-rule last:border-b-0">
                    <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-16 sm:px-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-end lg:px-20 lg:py-24">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                          {num} — {section.eyebrow || 'Contact'}
                        </p>
                        {section.heading?.trim() && (
                          <h2 id="contact-heading" className="mt-6 font-display text-[clamp(2.6rem,5vw,4rem)] leading-[0.98] text-ink">
                            {section.heading.trim()}
                          </h2>
                        )}
                        {(section.showSocialLinks ?? true) && site.contactLinks.length > 0 && (
                          <ul aria-label="Social profiles" className="mt-6 flex flex-wrap items-center gap-6">
                            {site.contactLinks.map((link) => (
                              <li key={`${link.label}:${link.url}`}>
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ink transition-colors hover:text-accent"
                                >
                                  {link.label} <span aria-hidden="true" className="text-accent">↗</span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-4 md:items-end">
                        <ContactTrigger
                          site={site}
                          className="inline-flex min-h-[46px] items-center rounded-[2px] border border-accent bg-accent px-6 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-surface transition-colors hover:bg-accent-hover hover:text-[var(--color-accent-hover-text,#fffdf8)]"
                        >
                          {section.primaryCtaLabel || 'Start a conversation'} <span aria-hidden="true" className="ml-2">→</span>
                        </ContactTrigger>
                        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted md:text-right">
                          {availability}
                        </p>
                      </div>
                    </div>
                  </section>
                );
              }
            }
          };

          return layout.sections.filter((s) => s.enabled).map(renderSection);
        })()}
      </main>

      <SiteFooter site={site} />
    </>
  );
}

function ProjectCard({ project, index }: { project: PublicProjectDTO; index: number }) {
  return (
    <article className="flex flex-col">
      {project.coverMedia && (
        <Link href={`/projects/${project.slug}`} className="group mb-4 block">
          <MediaFrame media={project.coverMedia} project={project} slot="grid" hoverZoom />
        </Link>
      )}
      <div>
        <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-accent">
          {String(index).padStart(2, '0')} / {project.category || DEFAULT_PROJECT_CATEGORY}
        </p>
        <h3 className="mt-2 font-display text-2xl leading-tight text-ink">
          <Link
            href={`/projects/${project.slug}`}
            className="group inline-flex items-baseline gap-1.5 transition-colors hover:text-accent"
          >
            <span>{project.title}</span>
            <span
              aria-hidden="true"
              className="text-[0.8em] text-accent opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              ↗
            </span>
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-secondary">
          {project.tagline || project.summary || 'Case study in progress.'}
        </p>
        {project.techStack.length > 0 && (
          <ul aria-label="Technologies used" className="mt-4 flex flex-wrap gap-1.5">
            {project.techStack.slice(0, 4).map((tech) => (
              <li
                key={tech}
                className="border border-rule px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-secondary"
              >
                {tech}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function CornerTicks() {
  const base = 'pointer-events-none absolute h-3.5 w-3.5 border-ink/20';
  return (
    <span aria-hidden="true">
      <span className={`${base} left-3 top-3 border-l border-t`} />
      <span className={`${base} right-3 top-3 border-r border-t`} />
      <span className={`${base} bottom-3 left-3 border-b border-l`} />
      <span className={`${base} bottom-3 right-3 border-b border-r`} />
    </span>
  );
}

function availabilityLabel(site: SiteSettingsDTO): string {
  if (site.availabilityNote?.trim()) return site.availabilityNote.trim();
  if (site.availabilityStatus === 'open') return 'Open to roles';
  if (site.availabilityStatus === 'limited') return 'Limited availability';
  return 'Unavailable';
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function deriveStack(projects: PublicProjectDTO[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const project of projects) {
    for (const tech of project.techStack) {
      const key = tech.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(tech);
      }
    }
  }
  return out.slice(0, 12);
}
