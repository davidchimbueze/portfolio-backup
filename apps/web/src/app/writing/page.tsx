import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchPublicManifest } from '@/lib/api';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Writing',
  description: 'Engineering notes and technical articles.',
};

export default async function WritingIndexPage() {
  const { site, posts } = await fetchPublicManifest();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-8 font-mono text-xs">
        <Link href="/" className="text-emerald-400 hover:underline">
          ← cd ~/portfolio
        </Link>
      </nav>

      <header className="border-b border-[#232834] pb-6">
        <h1 className="text-3xl font-bold text-gray-50">Writing</h1>
        <p className="mt-2 text-sm text-gray-400">
          Engineering notes and architecture write-ups by {site.ownerName}.
        </p>
      </header>

      <main id="main-content" className="mt-8">
        {posts.length === 0 ? (
          <p className="font-mono text-sm text-gray-500">No published posts yet.</p>
        ) : (
          <ul className="divide-y divide-[#232834]">
            {posts.map((post) => (
              <li key={post.id} className="py-6">
                <div className="font-mono text-xs text-gray-500">
                  {new Date(post.publishedAt).toLocaleDateString()}
                </div>
                <h2 className="mt-1 text-xl font-semibold text-gray-100">
                  <Link href={`/writing/${post.slug}`} className="hover:text-emerald-400">
                    {post.title}
                  </Link>
                </h2>
                {post.summary && <p className="mt-2 text-sm text-gray-400">{post.summary}</p>}
                {post.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-[#232834] bg-[#11141a] px-2 py-0.5 font-mono text-[11px] text-gray-300"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
