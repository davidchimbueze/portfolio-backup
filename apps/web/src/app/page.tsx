import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ProjectIndex } from '@/components/ProjectIndex';
import { ProjectPlate } from '@/components/ProjectPlate';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { fetchPublicManifest } from '@/lib/api';
import type { PublicProjectDTO, SiteSettingsDTO } from '@portfolio/shared';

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
  const { site, projects, posts } = manifest;

  const featured = projects.find((p) => p.featured) ?? projects[0] ?? null;
  const remainder = projects.filter((p) => p.id !== featured?.id).slice(0, 3);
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

  const contactHref = site.emailPublic
    ? `mailto:${site.emailPublic}`
    : site.bookingUrl || '/#work';

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />
      <SiteHeader site={site} active="work" />

      <main id="main-content">
        {/* 01 — Hero */}
        <section aria-labelledby="hero-heading" className="border-b border-rule">
          <div className="mx-auto grid max-w-[1280px] gap-12 px-5 py-14 sm:px-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-20 lg:px-20 lg:py-20">
            <div className="flex flex-col justify-center">
              <p className="flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                {site.headline}
              </p>
              <h1
                id="hero-heading"
                className="mt-5 font-display text-[clamp(2.9rem,6.2vw,4.6rem)] leading-[0.96] text-ink"
              >
                Intelligence, built
                <br />
                for the real world.
              </h1>
              <p className="mt-7 max-w-[46ch] text-[1.05rem] leading-relaxed text-secondary">
                {site.tagline ||
                  'I build AI and software that has to work outside the notebook — forecasting models, agent tooling, and privacy-first infrastructure.'}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="#work"
                  className="inline-flex min-h-[46px] items-center rounded-[2px] bg-accent px-6 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-surface transition-colors hover:bg-accent-hover focus-visible:bg-accent-press"
                >
                  View selected work
                </Link>
                {featured && (
                  <Link
                    href={`/projects/${featured.slug}`}
                    className="inline-flex min-h-[46px] items-center gap-2 border border-rule px-6 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-ink transition-colors hover:border-ink"
                  >
                    Read the case study <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>

              <p className="mt-9 flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] text-secondary">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    site.availabilityStatus === 'unavailable' ? 'bg-muted' : 'bg-open'
                  }`}
                  aria-hidden="true"
                />
                {availability}
              </p>
              {(site.location || site.timezone) && (
                <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                  {[site.location, site.timezone].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>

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
          </div>
        </section>

        {/* 02 — Working across */}
        <section aria-label="Working across" className="border-b border-rule">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-baseline justify-between gap-4 px-5 py-5 sm:px-10 lg:px-20">
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">
              Working across
            </span>
            <p className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[9px] uppercase tracking-[0.14em] text-secondary">
              {stack.length > 0 ? (
                stack.map((item, i) => (
                  <span key={item} className="flex items-center gap-3">
                    {item}
                    {i < stack.length - 1 && <span className="text-rule">·</span>}
                  </span>
                ))
              ) : (
                <span className="text-muted">Stack not set</span>
              )}
            </p>
          </div>
        </section>

        {/* 03 — Selected work */}
        <section id="work" aria-labelledby="work-heading" className="border-b border-rule">
          <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                02 — Selected work
              </p>
              <Link
                href="#index"
                className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink transition-colors hover:text-accent"
              >
                Full index ({projects.length}) →
              </Link>
            </div>
            <h2 id="work-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
              Built to be used.
            </h2>

            {featured ? (
              <>
                <article className="mt-12 grid gap-8 border-t border-rule pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:gap-14">
                  <div className="flex flex-col">
                    <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-accent">
                      01 / {featured.category || 'Engineering'}
                    </p>
                    <h3 className="mt-3 font-display text-[clamp(2rem,3.6vw,2.9rem)] leading-[1.02] text-ink">
                      <Link href={`/projects/${featured.slug}`} className="transition-colors hover:text-accent">
                        {featured.title}
                      </Link>
                    </h3>
                    <p className="mt-4 max-w-[54ch] text-[0.98rem] leading-relaxed text-secondary">
                      {featured.tagline || featured.summary || 'Case study in progress.'}
                    </p>

                    {featured.metrics.length > 0 && (
                      <dl className="mt-8 grid max-w-md grid-cols-3 gap-6 border-t border-rule pt-5">
                        {featured.metrics.slice(0, 3).map((metric) => (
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
                    )}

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
                      Read case study <span aria-hidden="true">→</span>
                    </Link>
                  </div>

                  <Link href={`/projects/${featured.slug}`} className="group block">
                    <div className="aspect-[600/420] overflow-hidden border border-rule bg-surface">
                      {featured.coverMedia ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={featured.coverMedia.url}
                          alt={featured.coverMedia.altText || `${featured.title} cover`}
                          className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-[1.015]"
                        />
                      ) : (
                        <ProjectPlate
                          project={featured}
                          className="transition-transform duration-500 group-hover:scale-[1.015]"
                        />
                      )}
                    </div>
                    <p className="mt-2 font-mono text-[8px] uppercase tracking-[0.16em] text-muted">
                      {featured.coverMedia?.caption || (featured.coverMedia ? featured.title : 'Schematic — not live data')}
                    </p>
                  </Link>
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

        {/* 04 — Index */}
        <section id="index" aria-labelledby="index-heading" className="border-b border-rule">
          <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                03 — Project index
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
                {projects.length} {projects.length === 1 ? 'repository' : 'repositories'}
              </p>
            </div>
            <h2 id="index-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
              Every repository, indexed.
            </h2>
            <div className="mt-10">
              <ProjectIndex projects={projects} />
            </div>
          </div>
        </section>

        {/* 05 — Stack */}
        <section aria-labelledby="stack-heading" className="border-b border-rule">
          <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-16 sm:px-10 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-20 lg:py-20">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">04 — Technical stack</p>
              <h2 id="stack-heading" className="mt-6 font-display text-3xl leading-tight text-ink">
                Tools, not badges.
              </h2>
            </div>
            <div>
              {stack.length > 0 ? (
                <ul aria-label="Technical stack" className="flex flex-wrap gap-2">
                  {stack.map((item) => (
                    <li
                      key={item}
                      className="border border-rule bg-surface px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-secondary"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-mono text-xs text-muted">Stack not set.</p>
              )}
              <p className="mt-6 max-w-[60ch] text-sm leading-relaxed text-secondary">
                Derived from the stacks of the projects published here. Nothing on this page is a
                proficiency score.
              </p>
            </div>
          </div>
        </section>

        {/* 06 — Writing */}
        <section aria-labelledby="writing-heading" className="border-b border-rule">
          <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">05 — Writing</p>
              {posts.length > 0 && (
                <Link href="/writing" className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink hover:text-accent">
                  All notes ({posts.length}) →
                </Link>
              )}
            </div>
            <h2 id="writing-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
              Notes, when they&rsquo;re ready.
            </h2>

            {posts.length > 0 ? (
              <ul className="mt-10 divide-y divide-rule border-y border-rule">
                {posts.slice(0, 4).map((post) => (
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
            ) : (
              <div className="mt-10 border border-rule bg-surface p-8">
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">0 published</p>
                <p className="mt-3 font-display text-2xl italic text-secondary">
                  The first note is still in draft.
                </p>
                <p className="mt-2 max-w-prose text-sm text-secondary">
                  Long-form notes on forecasting, agent tooling and infrastructure will land here.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* 07 — Approach */}
        <section id="approach" aria-labelledby="approach-heading" className="border-b border-rule">
          <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 lg:px-20 lg:py-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">06 — Approach</p>
            <h2 id="approach-heading" className="mt-6 font-display text-[clamp(2.4rem,4.4vw,3.4rem)] leading-none text-ink">
              How work.
            </h2>
            <div className="mt-12 grid gap-10 border-t border-rule pt-8 md:grid-cols-3">
              {PRINCIPLES.map((principle) => (
                <div key={principle.label}>
                  <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent">{principle.label}</p>
                  <h3 className="mt-3 font-display text-2xl leading-tight text-ink">{principle.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-secondary">{principle.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 08 — Contact */}
        <section aria-labelledby="contact-heading">
          <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-16 sm:px-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-end lg:px-20 lg:py-24">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">07 — Contact</p>
              <h2 id="contact-heading" className="mt-6 font-display text-[clamp(2.6rem,5vw,4rem)] leading-[0.98] text-ink">
                Let&rsquo;s build something
                <br />
                that holds up.
              </h2>
            </div>
            <div className="flex flex-col items-start gap-4 md:items-end">
              <Link
                href={contactHref}
                className="inline-flex min-h-[46px] items-center rounded-[2px] bg-accent px-6 py-3 font-mono text-[11px] uppercase tracking-[0.12em] text-surface transition-colors hover:bg-accent-hover"
              >
                Start a conversation <span aria-hidden="true" className="ml-2">→</span>
              </Link>
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted md:text-right">
                {availability}
              </p>
              {site.contactLinks.length > 0 && (
                <ul className="flex flex-wrap gap-x-5 gap-y-2 md:justify-end">
                  {site.contactLinks.map((link) => (
                    <li key={`${link.label}-${link.url}`}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[10px] uppercase tracking-[0.14em] text-secondary underline-offset-4 transition-colors hover:text-accent hover:underline"
                      >
                        {link.label} <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {site.resumeUrl && (
                <Link
                  href={site.resumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[10px] uppercase tracking-[0.14em] text-secondary underline-offset-4 transition-colors hover:text-accent hover:underline"
                >
                  Download résumé <span aria-hidden="true">↗</span>
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter site={site} />
    </>
  );
}

const PRINCIPLES = [
  {
    label: '01 — Evidence',
    title: "Out-of-sample or it didn't happen.",
    body: 'Every model earns its place on data it has never seen. If it only works in the notebook, it does not work.',
  },
  {
    label: '02 — Autonomy',
    title: 'Autonomy is earned.',
    body: 'Agents get freedom in proportion to what we can verify. Everything else keeps a human in the loop.',
  },
  {
    label: '03 — Privacy',
    title: 'Encrypt by default.',
    body: 'Infrastructure should not require trust. Keep the surface small, the logs minimal, and the keys yours.',
  },
] as const;

function ProjectCard({ project, index }: { project: PublicProjectDTO; index: number }) {
  return (
    <article className="flex flex-col">
      <Link href={`/projects/${project.slug}`} className="group block">
        <div className="aspect-[3/2] overflow-hidden border border-rule bg-surface">
          {project.coverMedia ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={project.coverMedia.url}
              alt={project.coverMedia.altText || `${project.title} cover`}
              className="h-full w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <ProjectPlate project={project} className="transition-transform duration-500 group-hover:scale-[1.02]" />
          )}
        </div>
      </Link>
      <p className="mt-4 font-mono text-[8.5px] uppercase tracking-[0.16em] text-accent">
        {String(index).padStart(2, '0')} / {project.category || 'Engineering'}
      </p>
      <h3 className="mt-2 font-display text-2xl leading-tight text-ink">
        <Link href={`/projects/${project.slug}`} className="transition-colors hover:text-accent">
          {project.title}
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
