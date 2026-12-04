'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { PublicPostDTO, PublicProjectDTO } from '@portfolio/shared';

interface CommandPaletteProps {
  projects: PublicProjectDTO[];
  posts: PublicPostDTO[];
}

export function CommandPalette({ projects, posts }: CommandPaletteProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const items = [
    { label: 'Home', hint: '/', href: '/' },
    { label: 'Writing & Notes', hint: '/writing', href: '/writing' },
    ...projects.map((p) => ({
      label: p.title,
      hint: `/projects/${p.slug}`,
      href: `/projects/${p.slug}`,
    })),
    ...posts.map((post) => ({
      label: `Post: ${post.title}`,
      hint: `/writing/${post.slug}`,
      href: `/writing/${post.slug}`,
    })),
  ].filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[36px] items-center gap-2 rounded border border-[#232834] bg-[#11141a] px-2.5 py-1 font-mono text-xs text-gray-400 hover:border-emerald-500/50 hover:text-gray-200"
      >
        <span>Search</span>
        <kbd className="rounded bg-[#171b23] px-1.5 py-0.5 text-[10px] text-gray-400">Ctrl K</kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-24 backdrop-blur-xs"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-lg border border-[#232834] bg-[#11141a] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to project, post, or route..."
              className="w-full border-b border-[#232834] bg-transparent px-4 py-3 font-mono text-sm text-gray-100 placeholder-gray-500 focus:outline-none"
            />
            <ul className="max-h-72 overflow-y-auto divide-y divide-[#232834]">
              {items.length === 0 ? (
                <li className="px-4 py-6 text-center font-mono text-xs text-gray-500">
                  No matching routes
                </li>
              ) : (
                items.map((item) => (
                  <li key={item.href}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(item.href);
                      }}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-sm text-gray-200 hover:bg-[#171b23]"
                    >
                      <span>{item.label}</span>
                      <span className="font-mono text-xs text-emerald-400">{item.hint}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
