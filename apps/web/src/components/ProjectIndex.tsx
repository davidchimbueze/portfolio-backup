'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { sortProjectCategories, type PublicProjectDTO } from '@portfolio/shared';

const PAGE_SIZE = 6;

export function ProjectIndex({ projects }: { projects: PublicProjectDTO[] }) {
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const resultsRef = useRef<HTMLDivElement>(null);

  const categories = useMemo(
    () => ['All', ...sortProjectCategories(projects.map((project) => project.category))],
    [projects]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return projects.filter((project) => {
      if (selectedCategory !== 'All' && project.category !== selectedCategory) return false;
      if (needle === '') return true;
      const haystack = [
        project.title,
        project.tagline,
        project.summary,
        project.category,
        project.role,
        ...project.techStack,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [projects, selectedCategory, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = filtered.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, filtered.length);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selectCategory = (category: string) => {
    setSelectedCategory(category);
    setPage(1);
  };

  const updateQuery = (value: string) => {
    setQuery(value);
    setPage(1);
  };

  const goToPage = (next: number) => {
    const clamped = Math.min(Math.max(1, next), totalPages);
    setPage(clamped);
    requestAnimationFrame(() => {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth';
      resultsRef.current?.scrollIntoView({ behavior, block: 'start' });
    });
  };

  if (projects.length === 0) {
    return (
      <p className="border border-rule bg-surface px-5 py-6 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        No repositories published yet.
      </p>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => selectCategory(cat)}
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

        <label className="flex w-full items-center gap-3 border border-rule bg-surface px-3 py-2 lg:w-[300px]">
          <span className="sr-only">Search projects</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5 shrink-0 fill-none stroke-muted"
            strokeWidth="1.4"
          >
            <circle cx="7" cy="7" r="4.6" />
            <path d="M10.4 10.4 14 14" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            placeholder="Search title, stack, role…"
            className="w-full bg-transparent font-mono text-[10px] uppercase tracking-[0.1em] text-ink placeholder:text-muted focus:outline-none"
          />
          {query !== '' && (
            <button
              type="button"
              onClick={() => updateQuery('')}
              className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink"
            >
              Clear
            </button>
          )}
        </label>
      </div>

      <p aria-live="polite" className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
        {filtered.length === 0
          ? `0 of ${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`
          : `Showing ${pageStart}–${pageEnd} of ${filtered.length} ${
              filtered.length === 1 ? 'project' : 'projects'
            }`}
      </p>

      <div
        ref={resultsRef}
        id="project-index-results"
        className="mt-6 scroll-mt-24 overflow-x-auto"
      >
        <table className="w-full min-w-[560px] border-collapse text-left">
          <caption className="sr-only">
            Project index, filterable by category and searchable by title, stack and role
          </caption>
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
            {visible.map((project) => (
              <tr key={project.id} className="group border-b border-rule/70">
                <td className="py-4 pr-4 align-top">
                  <Link
                    href={`/projects/${project.slug}`}
                    className="inline-flex items-baseline gap-1.5 font-display text-[1.35rem] leading-snug text-ink transition-colors group-hover:text-accent group-focus-within:text-accent"
                  >
                    {project.title}
                    <span
                      aria-hidden="true"
                      className="text-[0.8em] text-accent opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                    >
                      ↗
                    </span>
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
          No projects match this filter.
        </p>
      )}

      {totalPages > 1 && (
        <nav
          aria-label="Project index pages"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4"
        >
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
            className="min-h-[32px] border border-rule px-3 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-secondary transition-colors hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Previous
          </button>

          <div className="flex flex-wrap items-center gap-1">
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                aria-label={`Page ${pageNumber}`}
                aria-current={pageNumber === currentPage ? 'page' : undefined}
                onClick={() => goToPage(pageNumber)}
                className={`min-h-[32px] min-w-[32px] border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] transition-colors ${
                  pageNumber === currentPage
                    ? 'border-ink bg-ink text-paper'
                    : 'border-rule text-secondary hover:border-ink hover:text-ink'
                }`}
              >
                {pageNumber}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="min-h-[32px] border border-rule px-3 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-secondary transition-colors hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}
