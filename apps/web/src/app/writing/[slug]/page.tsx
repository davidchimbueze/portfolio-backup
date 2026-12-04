import type { Metadata } from 'next';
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
  const post = manifest.posts.find((p) => p.slug === slug);
  if (!post) return { title: 'Post Not Found' };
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
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-8 font-mono text-xs">
        <Link href="/writing" className="text-emerald-400 hover:underline">
          ← All writing
        </Link>
      </nav>

      <main id="main-content">
        <header className="border-b border-[#232834] pb-6">
          <div className="font-mono text-xs text-gray-500">
            {new Date(post.publishedAt).toLocaleDateString()}
          </div>
          <h1 className="mt-2 text-3xl font-bold text-gray-50">{post.title}</h1>
          {post.summary && <p className="mt-3 text-base text-gray-400">{post.summary}</p>}
        </header>

        <article className="prose prose-invert mt-8 max-w-none text-gray-300">
          <Markdown rehypePlugins={[rehypeSanitize]}>{post.contentMd}</Markdown>
        </article>
      </main>
    </div>
  );
}
