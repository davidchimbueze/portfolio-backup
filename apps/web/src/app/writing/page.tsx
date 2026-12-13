import type { Metadata } from 'next';
import Link from 'next/link';
import { resolvePublicLayout } from '@portfolio/shared';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { fetchPublicManifest } from '@/lib/api';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Writing',
  description: 'Engineering notes and technical articles.',
};

export default async function WritingIndexPage() {
  const { site, posts } = await fetchPublicManifest();
  const writingPage = resolvePublicLayout(site.publicLayout).writingPage!;
  const notices = posts.filter((post) => post.kind === 'notice');
  const notes = posts.filter((post) => post.kind !== 'notice');

  return (
    <>
      <SiteHeader site={site} active="writing" />
      <main id="main-content">
        <section className="border-b border-rule">
          <div className="mx-auto max-w-[1280px] px-5 pb-14 pt-10 sm:px-10 lg:px-20">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">{writingPage.eyebrow}</p>
            <h1 className="mt-5 font-display text-[clamp(3rem,7vw,5rem)] leading-[0.95] text-ink">
              {writingPage.heading}
            </h1>
            <p className="mt-5 max-w-[54ch] text-lg leading-relaxed text-secondary">
              {writingPage.subtitle}
            </p>
            <p className="mt-6">
              <a
                href="/writing/rss.xml"
                className="font-mono text-[10px] uppercase tracking-[0.16em] text-secondary underline-offset-4 transition-colors hover:text-accent hover:underline"
              >
                Subscribe (RSS) <span aria-hidden="true">↗</span>
              </a>
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-[1280px] px-5 sm:px-10 lg:px-20">
          {notices.length > 0 && (
            <div className="mb-10 mt-10 border border-rule bg-surface">
              <div className="flex items-baseline justify-between gap-4 border-b border-rule px-6 py-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-accent">Notices</p>
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
                  {notices.length} {notices.length === 1 ? 'announcement' : 'announcements'}
                </p>
              </div>
              <ul className="divide-y divide-rule">
                {notices.map((notice) => (
                  <li key={notice.id} className="px-6 py-5">
                    <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                      {formatDate(notice.publishedAt)}
                    </p>
                    <h2 className="mt-1 font-display text-[1.5rem] leading-tight text-ink">
                      <Link href={`/writing/${notice.slug}`} className="transition-colors hover:text-accent">
                        {notice.title}
                      </Link>
                    </h2>
                    {notice.summary && (
                      <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-secondary">
                        {notice.summary}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {notes.length === 0 ? (
            <div className="my-16 border border-rule bg-surface p-8">
              <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">0 published</p>
              <p className="mt-3 font-display text-2xl italic text-secondary">
                The first note is still in draft.
              </p>
              <p className="mt-2 max-w-prose text-sm text-secondary">
                Nothing is published here yet. When a note ships it will appear in this index.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-rule border-b border-rule">
              {notes.map((post) => (
                <li key={post.id}>
                  <article className="grid gap-4 py-8 md:grid-cols-[160px_minmax(0,1fr)] md:gap-10">
                    <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                      {formatDate(post.publishedAt)}
                    </p>
                    <div>
                      <h2 className="font-display text-[1.7rem] leading-tight text-ink">
                        <Link href={`/writing/${post.slug}`} className="transition-colors hover:text-accent">
                          {post.title}
                        </Link>
                      </h2>
                      {post.summary && (
                        <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-secondary">{post.summary}</p>
                      )}
                      {post.tags.length > 0 && (
                        <ul className="mt-4 flex flex-wrap gap-1.5">
                          {post.tags.map((tag) => (
                            <li
                              key={tag}
                              className="border border-rule px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-secondary"
                            >
                              {tag}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter site={site} />
    </>
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
