'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { PublicProjectDTO } from '@portfolio/shared';

export function ProjectIndex({ projects }: { projects: PublicProjectDTO[] }) {
  const [selectedCategory, setSelectedCategory] = useState('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(projects.map((p) => p.category).filter(Boolean)))],
    [projects]
  );

  const filtered = useMemo(
    () =>
      selectedCategory === 'All'
        ? projects
        : projects.filter((p) => p.category === selectedCategory),
    [projects, selectedCategory]
  );

  if (projects.length === 0) {
    return (
      <p className="border border-rule bg-surface px-5 py-6 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        No repositories published yet.
      </p>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[30px] rounded-full border px-3 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                active
                  ? 'border-ink bg-ink text-paper'
                  : 'border-rule bg-transparent text-secondary hover:border-ink hover:text-ink'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <caption className="sr-only">Project index, filterable by category</caption>
          <thead>
            <tr className="border-y border-rule">
              <th scope="col" className="py-3 pr-4 font-mono text-[8.5px] font-medium uppercase tracking-[0.16em] text-muted">
                Project
              </th>
              <th scope="col" className="px-4 py-3 font-mono text-[8.5px] font-medium uppercase tracking-[0.16em] text-muted">
                Category
              </th>
              <th scope="col" className="px-4 py-3 font-mono text-[8.5px] font-medium uppercase tracking-[0.16em] text-muted">
                Stack
              </th>
              <th scope="col" className="py-3 pl-4 text-right font-mono text-[8.5px] font-medium uppercase tracking-[0.16em] text-muted">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((project) => (
              <tr key={project.id} className="group border-b border-rule/70 transition-colors hover:bg-surface">
                <td className="py-4 pr-4 align-top">
                  <Link
                    href={`/projects/${project.slug}`}
                    className="font-display text-[1.35rem] leading-snug text-ink transition-colors group-hover:text-accent"
                  >
                    {project.title}
                  </Link>
                  {(project.tagline || project.summary) && (
                    <p className="mt-0.5 max-w-[42ch] truncate text-xs text-muted">
                      {project.tagline || project.summary}
                    </p>
                  )}
                </td>
                <td className="px-4 py-4 align-top font-mono text-[9px] uppercase tracking-[0.1em] text-secondary">
                  {project.category || '—'}
                </td>
                <td className="px-4 py-4 align-top font-mono text-[9px] uppercase tracking-[0.08em] text-secondary">
                  {project.techStack.length > 0 ? project.techStack.slice(0, 4).join(' · ') : '—'}
                </td>
                <td className="py-4 pl-4 text-right align-top">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-secondary">
                    <span className="h-1 w-1 rounded-full bg-open" aria-hidden="true" />
                    {project.status.replace('_', ' ')}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <p className="py-8 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          No projects in this category.
        </p>
      )}
    </div>
  );
}
