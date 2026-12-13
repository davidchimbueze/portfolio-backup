'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  resolvePublicLayout,
  type AdminPostDTO,
  type PostKind,
  type PublicLayoutConfig,
  type SiteSettingsDTO,
} from '@portfolio/shared';
import { apiProxyFetch } from '@/lib/api';

interface FormState {
  title: string;
  slug: string;
  summary: string;
  contentMd: string;
  tagsText: string;
  kind: PostKind;
  noticeEnabled: boolean;
  published: boolean;
}

const EMPTY_FORM: FormState = {
  title: '',
  slug: '',
  summary: '',
  contentMd: '',
  tagsText: '',
  kind: 'note',
  noticeEnabled: false,
  published: false,
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export default function AdminWritingPage() {
  const [posts, setPosts] = useState<AdminPostDTO[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<PublicLayoutConfig | null>(null);
  const [writingEyebrow, setWritingEyebrow] = useState('Writing');
  const [writingHeading, setWritingHeading] = useState('Notes, in public.');
  const [writingSubtitle, setWritingSubtitle] = useState('');
  const [pageBusy, setPageBusy] = useState(false);
  const [pageMessage, setPageMessage] = useState<string | null>(null);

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

  useEffect(() => {
    apiProxyFetch<SiteSettingsDTO>('admin/settings')
      .then((data) => {
        const resolved = resolvePublicLayout(data.publicLayout);
        setLayout(resolved);
        setWritingEyebrow(resolved.writingPage?.eyebrow ?? 'Writing');
        setWritingHeading(resolved.writingPage?.heading ?? 'Notes, in public.');
        setWritingSubtitle(resolved.writingPage?.subtitle ?? '');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load the writing page header')
      );
  }, []);

  const saveWritingPage = async () => {
    if (!layout) return;
    setPageBusy(true);
    setError(null);
    setPageMessage(null);
    try {
      const response = await apiProxyFetch<{ publicLayout: PublicLayoutConfig }>('admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          publicLayout: {
            ...layout,
            writingPage: {
              eyebrow: writingEyebrow,
              heading: writingHeading,
              subtitle: writingSubtitle,
            },
          },
        }),
      });
      setLayout(resolvePublicLayout(response.publicLayout));
      setPageMessage('Writing page header saved and public manifest updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the writing page header');
    } finally {
      setPageBusy(false);
    }
  };

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const startEdit = (post: AdminPostDTO) => {
    setEditingId(post.id);
    setForm({
      title: post.title,
      slug: post.slug,
      summary: post.summary,
      contentMd: post.contentMd,
      tagsText: post.tags.join(', '),
      kind: post.kind,
      noticeEnabled: post.noticeEnabled,
      published: post.published,
    });
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const payload = {
        title: form.title,
        slug: form.slug || slugify(form.title),
        summary: form.summary,
        contentMd: form.contentMd,
        tags: form.tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        kind: form.kind,
        noticeEnabled: form.kind === 'notice' ? form.noticeEnabled : false,
        published: form.published,
      };

      if (editingId) {
        await apiProxyFetch(`admin/posts/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiProxyFetch('admin/posts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      resetForm();
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save post');
    } finally {
      setBusy(false);
    }
  };

  const patchPost = async (post: AdminPostDTO, body: Partial<AdminPostDTO>) => {
    setError(null);
    try {
      await apiProxyFetch(`admin/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update post');
    }
  };

  const deletePost = async (post: AdminPostDTO) => {
    if (!confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    try {
      await apiProxyFetch(`admin/posts/${post.id}`, { method: 'DELETE' });
      if (editingId === post.id) resetForm();
      await loadPosts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete post');
    }
  };

  return (
    <main id="main-content" className="mx-auto max-w-4xl space-y-8">
      <header className="border-b border-console-line pb-4">
        <h1 className="font-display text-[2rem] leading-none text-console-text">Writing</h1>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-console-dim">
          Publish notes to /writing · promote a notice as the site popup
        </p>
      </header>

      {error && (
        <div role="alert" className="border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 border border-console-line bg-console p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Writing entry type"
            className="inline-flex border border-console-line"
          >
            {(['note', 'notice'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={form.kind === kind}
                onClick={() => update('kind', kind)}
                className={`min-h-[36px] px-4 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                  form.kind === kind
                    ? 'bg-emerald text-console-bg'
                    : 'text-console-muted hover:text-console-text'
                }`}
              >
                {kind === 'note' ? 'Note' : 'Notice'}
              </button>
            ))}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-console-muted hover:text-console-text"
            >
              Cancel edit
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <input
            required
            value={form.title}
            onChange={(e) => update('title', e.target.value)}
            placeholder="Article title"
            className="rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text focus:border-console-focus focus:outline-none"
          />
          <input
            value={form.slug}
            onChange={(e) => update('slug', e.target.value)}
            placeholder="slug-url (auto if blank)"
            className="rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text focus:border-console-focus focus:outline-none"
          />
        </div>
        <input
          value={form.summary}
          onChange={(e) => update('summary', e.target.value)}
          placeholder="One-line summary"
          className="w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text focus:border-console-focus focus:outline-none"
        />
        <input
          value={form.tagsText}
          onChange={(e) => update('tagsText', e.target.value)}
          placeholder="Tags (comma-separated)"
          className="w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text focus:border-console-focus focus:outline-none"
        />
        <textarea
          rows={8}
          value={form.contentMd}
          onChange={(e) => update('contentMd', e.target.value)}
          placeholder="Markdown content..."
          className="w-full rounded border border-console-line bg-console-input px-3 py-2 font-mono text-xs text-console-text focus:border-console-focus focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
              <input
                type="checkbox"
                checked={form.published}
                onChange={(e) => update('published', e.target.checked)}
                className="accent-emerald"
              />
              Publish immediately
            </label>
            {form.kind === 'notice' && (
              <label className="inline-flex items-center gap-2 font-mono text-xs text-console-muted">
                <input
                  type="checkbox"
                  checked={form.noticeEnabled}
                  onChange={(e) => update('noticeEnabled', e.target.checked)}
                  className="accent-emerald"
                />
                Show site notice
              </label>
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[40px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg disabled:opacity-50"
          >
            {busy ? 'Saving…' : editingId ? 'Save changes' : 'Create post'}
          </button>
        </div>
      </form>

      <ul className="divide-y divide-console-line border border-console-line bg-console">
        {posts.length === 0 && (
          <li className="p-4 font-mono text-xs text-console-dim">No writing entries yet.</li>
        )}
        {posts.map((post) => (
          <li key={post.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-console-text">{post.title}</span>
                {post.kind === 'notice' && (
                  <span className="border border-amber/40 bg-amber/10 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.1em] text-amber">
                    Notice
                  </span>
                )}
                {post.kind === 'notice' && post.published && (
                  <span
                    className={`font-mono text-[8px] uppercase tracking-[0.1em] ${
                      post.noticeEnabled ? 'text-emerald' : 'text-console-dim'
                    }`}
                  >
                    {post.noticeEnabled ? 'popup on' : 'popup off'}
                  </span>
                )}
              </div>
              <div className="font-mono text-xs text-console-dim">
                /writing/{post.slug} · {post.published ? 'published' : 'draft'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
              {post.kind === 'notice' && post.published && (
                <button
                  type="button"
                  onClick={() => patchPost(post, { noticeEnabled: !post.noticeEnabled })}
                  className={post.noticeEnabled ? 'text-amber hover:underline' : 'text-emerald hover:underline'}
                >
                  {post.noticeEnabled ? 'Disable popup' : 'Enable popup'}
                </button>
              )}
              <button
                type="button"
                onClick={() => patchPost(post, { published: !post.published })}
                className="text-emerald hover:underline"
              >
                {post.published ? 'Unpublish' : 'Publish'}
              </button>
              <button type="button" onClick={() => startEdit(post)} className="text-console-muted hover:underline">
                Edit
              </button>
              <button type="button" onClick={() => deletePost(post)} className="text-danger hover:underline">
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>

      <section className="space-y-4 border border-console-line bg-console p-6">
        <div>
          <h2 className="text-base font-semibold text-console-text">Writing page header</h2>
          <p className="mt-1 font-mono text-xs text-console-dim">
            These values appear at the top of the public /writing page.
          </p>
        </div>

        {pageMessage && (
          <p className="border border-emerald/40 bg-emerald/10 p-3 font-mono text-xs text-emerald">
            {pageMessage}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="writingEyebrow" className="block font-mono text-xs text-console-muted">
              Eyebrow Label
            </label>
            <input
              id="writingEyebrow"
              value={writingEyebrow}
              maxLength={80}
              onChange={(event) => setWritingEyebrow(event.target.value)}
              className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text focus:border-console-focus focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="writingHeading" className="block font-mono text-xs text-console-muted">
              Page Heading
            </label>
            <input
              id="writingHeading"
              value={writingHeading}
              maxLength={160}
              onChange={(event) => setWritingHeading(event.target.value)}
              className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text focus:border-console-focus focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="writingSubtitle" className="block font-mono text-xs text-console-muted">
            Subtitle
          </label>
          <input
            id="writingSubtitle"
            value={writingSubtitle}
            maxLength={300}
            onChange={(event) => setWritingSubtitle(event.target.value)}
            className="mt-1 w-full rounded border border-console-line bg-console-input px-3 py-2 text-sm text-console-text focus:border-console-focus focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void saveWritingPage()}
          disabled={pageBusy || !layout}
          className="min-h-[40px] rounded bg-emerald px-4 py-2 font-mono text-xs font-semibold text-console-bg disabled:opacity-50"
        >
          {pageBusy ? 'Saving…' : 'Save page header'}
        </button>
      </section>
    </main>
  );
}
