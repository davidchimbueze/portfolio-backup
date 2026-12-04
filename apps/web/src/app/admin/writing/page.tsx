'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminPostDTO } from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

export default function AdminWritingPage() {
  const [posts, setPosts] = useState<AdminPostDTO[]>([]);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [published, setPublished] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    try {
      const list = await apiProxyFetch<AdminPostDTO[]>('admin/posts');
      setPosts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load posts');
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiProxyFetch('admin/posts', {
        method: 'POST',
        body: JSON.stringify({
          title,
          slug: slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          summary,
          contentMd,
          tags: tagsText.split(',').map((s) => s.trim()).filter(Boolean),
          published,
        }),
      });
      setTitle('');
      setSlug('');
      setSummary('');
      setContentMd('');
      setTagsText('');
      setPublished(false);
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create post');
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-4xl space-y-8">
      <header className="border-b border-[#232834] pb-4">
        <h1 className="text-2xl font-bold text-gray-50">Writing / Blog</h1>
        <p className="mt-1 font-mono text-xs text-gray-400">Publish engineering notes to /writing</p>
      </header>

      {error && <div role="alert" className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">{error}</div>}

      <form onSubmit={handleCreate} className="space-y-4 rounded-lg border border-[#232834] bg-[#11141a] p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Article title" className="rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
          <input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="slug-url (auto if blank)" className="rounded border border-[#232834] bg-[#090b0e] px-3 py-2 font-mono text-xs text-gray-100" />
        </div>
        <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="One-line summary" className="w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
        <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="Tags (comma-separated)" className="w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 text-sm text-gray-100" />
        <textarea rows={8} value={contentMd} onChange={(e) => setContentMd(e.target.value)} placeholder="Markdown content..." className="w-full rounded border border-[#232834] bg-[#090b0e] px-3 py-2 font-mono text-xs text-gray-200" />
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 font-mono text-xs text-gray-300">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="accent-emerald-500" />
            Publish immediately
          </label>
          <button type="submit" className="min-h-[40px] rounded bg-emerald-500 px-4 py-2 font-mono text-xs font-semibold text-black hover:bg-emerald-400">
            Create Post
          </button>
        </div>
      </form>

      <ul className="divide-y divide-[#232834] rounded-lg border border-[#232834] bg-[#11141a]">
        {posts.map((post) => (
          <li key={post.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <div className="font-medium text-gray-100">{post.title}</div>
              <div className="font-mono text-xs text-gray-500">
                /writing/{post.slug} · {post.published ? 'published' : 'draft'}
              </div>
            </div>
            <div className="flex gap-3 font-mono text-xs">
              <button
                type="button"
                onClick={() => apiProxyFetch(`admin/posts/${post.id}`, { method: 'PATCH', body: JSON.stringify({ published: !post.published }) }).then(loadPosts)}
                className="text-emerald-400 hover:underline"
              >
                {post.published ? 'Unpublish' : 'Publish'}
              </button>
              <button
                type="button"
                onClick={() => apiProxyFetch(`admin/posts/${post.id}`, { method: 'DELETE' }).then(loadPosts)}
                className="text-red-400 hover:underline"
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
