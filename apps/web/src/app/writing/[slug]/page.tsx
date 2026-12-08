import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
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
  const post = manifest.posts.find((p) => p.slug === slug);
  if (!post) return { title: 'Note not found' };
  return {
    title: `${post.title} — ${manifest.site.ownerName}`,
    description: post.summary,
  };
}

export default async function WritingPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const manifest = await fetchPublicManifest();
  const post = manifest.posts.find((p) => p.slug === slug);
  if (!post) notFound();

  return (
    <>
      <SiteHeader site={manifest.site} active="writing" />
      <main id="main-content">
        <article>
          <header className="border-b border-rule">
            <div className="mx-auto max-w-[820px] px-5 pb-10 pt-8 sm:px-10">
              <nav aria-label="Breadcrumb" className="font-mono text-[9px] uppercase tracking-[0.16em]">
                <Link href="/writing" className="text-muted transition-colors hover:text-accent">
                  ← All writing
                </Link>
              </nav>
              <p className="mt-8 font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                {formatDate(post.publishedAt)}
              </p>
              <h1 className="mt-4 font-display text-[clamp(2.4rem,5.6vw,3.8rem)] leading-[0.98] text-ink">
                {post.title}
              </h1>
              {post.summary && (
                <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-secondary">{post.summary}</p>
              )}
              {post.tags.length > 0 && (
                <ul className="mt-6 flex flex-wrap gap-1.5">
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
          </header>

          <div className="mx-auto max-w-[820px] px-5 py-12 sm:px-10">
            <div className="editorial-copy">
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
                {post.contentMd}
              </Markdown>
            </div>
          </div>
        </article>
      </main>
      <SiteFooter site={manifest.site} />
    </>
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}
