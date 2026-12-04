'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { PublicProjectDTO } from '@portfolio/shared';

export function ProjectIndex({ projects }: { projects: PublicProjectDTO[] }) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTech, setSelectedTech] = useState<string>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(projects.map((p) => p.category).filter(Boolean)))],
    [projects]
  );

  const techs = useMemo(
    () => ['All', ...Array.from(new Set(projects.flatMap((p) => p.techStack))).slice(0, 10)],
    [projects]
  );

  const filtered = useMemo(
    () =>
      projects.filter((p) => {
        if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
        if (selectedTech !== 'All' && !p.techStack.includes(selectedTech)) return false;
        return true;
      }),
    [projects, selectedCategory, selectedTech]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[36px] rounded border px-2.5 py-1 font-mono text-xs transition-colors ${
                selectedCategory === cat
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#232834] bg-[#11141a] text-gray-400 hover:text-gray-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        {techs.length > 1 && (
          <select
            aria-label="Filter by technology"
            value={selectedTech}
            onChange={(e) => setSelectedTech(e.target.value)}
            className="min-h-[36px] rounded border border-[#232834] bg-[#11141a] px-2.5 py-1 font-mono text-xs text-gray-300"
          >
            {techs.map((t) => (
              <option key={t} value={t}>
                Stack: {t}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#232834] bg-[#11141a]">
        <table className="min-w-full divide-y divide-[#232834] text-left text-sm">
          <thead className="bg-[#171b23] font-mono text-[11px] uppercase tracking-wider text-gray-400">
            <tr>
              <th className="px-4 py-3">Project</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Stack</th>
              <th className="px-4 py-3 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#232834]">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-[#171b23]/70">
                <td className="px-4 py-3">
                  <Link href={`/projects/${p.slug}`} className="font-medium text-gray-100 hover:text-emerald-400">
                    {p.title}
                  </Link>
                  {(p.tagline || p.summary) && (
                    <div className="text-xs text-gray-400">{p.tagline || p.summary}</div>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-gray-400">{p.role || 'Engineer'}</td>
                <td className="px-4 py-3 font-mono text-xs text-gray-300">
                  {p.techStack.slice(0, 4).join(' · ')}
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs text-emerald-400">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
