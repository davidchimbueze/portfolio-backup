import type { Metadata } from 'next';
import Link from 'next/link';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import { CommandPalette } from '@/components/CommandPalette';
import { ProjectIndex } from '@/components/ProjectIndex';
import { PublicProjectCard } from '@/components/PublicProjectCard';
import { fetchPublicManifest } from '@/lib/api';

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { site } = await fetchPublicManifest();
  const title = site.seoTitle || `${site.ownerName} — ${site.headline}`;
  const description = site.seoDescription || site.tagline || site.headline;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website' },
  };
}

export default async function HomePage() {
  const manifest = await fetchPublicManifest();
  const { site, projects, posts, recentActivity } = manifest;

  const featured = projects.filter((p) => p.featured);
  const selectedWork = featured.length > 0 ? featured : projects.slice(0, 4);

  const availabilityLabel =
    site.availabilityStatus === 'open'
      ? 'Open to roles'
      : site.availabilityStatus === 'limited'
        ? 'Limited availability'
        : 'Unavailable';

  const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.ownerName,
    jobTitle: site.headline,
    url: site.contactLinks[0]?.url,
    knowsAbout: site.skills,
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personJsonLd) }}
      />

      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#232834] pb-5">
        <div className="flex items-center gap-3">
          <Link href="/" className="font-mono text-sm font-semibold text-emerald-400">
            ~/portfolio
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#232834] bg-[#11141a] px-2.5 py-0.5 font-mono text-[11px] text-gray-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            {site.availabilityNote || availabilityLabel}
          </span>
        </div>
        <nav aria-label="Primary" className="flex flex-wrap items-center gap-4 text-sm">
          <a href="#work" className="text-gray-400 hover:text-gray-100">
            Work
          </a>
          <a href="#projects" className="text-gray-400 hover:text-gray-100">
            Index
          </a>
          <Link href="/writing" className="text-gray-400 hover:text-gray-100">
            Writing
          </Link>
          <a href="#activity" className="text-gray-400 hover:text-gray-100">
            Activity
          </a>
          <CommandPalette projects={projects} posts={posts} />
        </nav>
      </header>

      <main id="main-content" className="mt-12 space-y-16">
        {/* Hero */}
        <section className="grid gap-8 border-b border-[#232834] pb-12 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              {site.headline}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-gray-50 sm:text-5xl">
              {site.ownerName}
            </h1>
            {site.tagline && (
              <p className="mt-4 max-w-2xl text-lg text-gray-300">{site.tagline}</p>
            )}
            {(site.location || site.timezone) && (
              <p className="mt-3 font-mono text-xs text-gray-400">
                {[site.location, site.timezone].filter(Boolean).join(' · ')}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {site.emailPublic && (
                <a
                  href={`mailto:${site.emailPublic}`}
                  className="inline-flex min-h-[44px] items-center rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-black hover:bg-emerald-400"
                >
                  Contact
                </a>
              )}
              {site.bookingUrl && (
                <a
                  href={site.bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center rounded-md border border-[#232834] bg-[#11141a] px-4 py-2 text-sm font-medium text-gray-200 hover:border-emerald-500/50"
                >
                  Book Call
                </a>
              )}
              {site.contactLinks.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center px-2 font-mono text-xs text-gray-400 hover:text-emerald-400"
                >
                  {link.label} ↗
                </a>
              ))}
            </div>
          </div>

          {/* Engineering Console Telemetry Card */}
          <aside className="rounded-lg border border-[#232834] bg-[#11141a] p-5 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-[#232834] pb-2 text-gray-400">
              <span>system.status</span>
              <span className="text-emerald-400">online</span>
            </div>
            <dl className="mt-4 space-y-3">
              <div className="flex justify-between">
                <dt className="text-gray-500">published_projects</dt>
                <dd className="text-gray-100">{projects.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">articles_published</dt>
                <dd className="text-gray-100">{posts.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">recent_snapshots</dt>
                <dd className="text-emerald-400">{recentActivity.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">skills_indexed</dt>
                <dd className="text-gray-100">{site.skills.length}</dd>
              </div>
            </dl>
          </aside>
        </section>

        {/* About */}
        {site.bioMd && (
          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              01 / About
            </h2>
            <div className="prose prose-invert mt-4 max-w-3xl text-gray-300">
              <Markdown rehypePlugins={[rehypeSanitize]}>{site.bioMd}</Markdown>
            </div>
          </section>
        )}

        {/* Selected Work */}
        <section id="work" aria-labelledby="work-heading">
          <div className="flex items-baseline justify-between">
            <h2 id="work-heading" className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              02 / Selected Work
            </h2>
          </div>
          {selectedWork.length === 0 ? (
            <p className="mt-4 font-mono text-sm text-gray-500">No published projects yet.</p>
          ) : (
            <div className="mt-4 grid gap-6 sm:grid-cols-2">
              {selectedWork.map((project) => (
                <PublicProjectCard key={project.id} project={project} />
              ))}
            </div>
          )}
        </section>

        {/* Full Project Index */}
        {projects.length > 0 && (
          <section id="projects" aria-labelledby="index-heading">
            <h2 id="index-heading" className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              03 / Project Index
            </h2>
            <div className="mt-4">
              <ProjectIndex projects={projects} />
            </div>
          </section>
        )}

        {/* Skills */}
        {site.skills.length > 0 && (
          <section id="skills" aria-labelledby="skills-heading">
            <h2 id="skills-heading" className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              04 / Technical Stack
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {site.skills.map((skill) => (
                <li
                  key={skill}
                  className="rounded border border-[#232834] bg-[#11141a] px-3 py-1.5 font-mono text-xs text-gray-200"
                >
                  {skill}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Writing */}
        {posts.length > 0 && (
          <section id="writing" aria-labelledby="writing-heading">
            <div className="flex items-center justify-between">
              <h2 id="writing-heading" className="font-mono text-xs uppercase tracking-widest text-emerald-400">
                05 / Writing
              </h2>
              <Link href="/writing" className="font-mono text-xs text-gray-400 hover:text-emerald-400">
                All posts →
              </Link>
            </div>
            <ul className="mt-4 divide-y divide-[#232834] rounded-lg border border-[#232834] bg-[#11141a]">
              {posts.slice(0, 4).map((post) => (
                <li key={post.id} className="p-4 hover:bg-[#171b23]/60">
                  <Link href={`/writing/${post.slug}`} className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium text-gray-100 hover:text-emerald-400">{post.title}</span>
                    <span className="font-mono text-xs text-gray-500">
                      {new Date(post.publishedAt).toLocaleDateString()}
                    </span>
                  </Link>
                  {post.summary && <p className="mt-1 text-sm text-gray-400">{post.summary}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Shipping Activity */}
        {recentActivity.length > 0 && (
          <section id="activity" aria-labelledby="activity-heading">
            <h2 id="activity-heading" className="font-mono text-xs uppercase tracking-widest text-emerald-400">
              06 / Shipping Activity
            </h2>
            <ul className="mt-4 space-y-2 rounded-lg border border-[#232834] bg-[#11141a] p-4 font-mono text-xs">
              {recentActivity.slice(0, 8).map((item, idx) => (
                <li key={`${item.projectSlug}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 text-gray-300">
                  <div>
                    <Link href={`/projects/${item.projectSlug}`} className="text-emerald-400 hover:underline">
                      {item.projectTitle}
                    </Link>
                    <span className="ml-2 text-gray-500">
                      {Object.entries(item.branchRefs)
                        .map(([b, sha]) => `${b}@${sha.slice(0, 7)}`)
                        .join(', ')}
                    </span>
                  </div>
                  <span className="text-gray-500">{new Date(item.createdAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <footer className="mt-20 flex flex-wrap items-center justify-between gap-4 border-t border-[#232834] pt-6 font-mono text-xs text-gray-500">
        <span>© {new Date().getFullYear()} {site.ownerName}</span>
        <span>Built with Next.js + Neon</span>
      </footer>
    </div>
  );
}
