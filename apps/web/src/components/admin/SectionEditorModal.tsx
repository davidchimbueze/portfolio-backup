'use client';

import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import type { ProjectSectionDTO, SectionKind } from '@portfolio/shared';

interface SectionEditorModalProps {
  section: ProjectSectionDTO | null;
  index: number | null;
  onClose: () => void;
  onChange: (updated: ProjectSectionDTO) => void;
}

export function SectionEditorModal({
  section,
  index,
  onClose,
  onChange,
}: SectionEditorModalProps) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!section) return;
    setTab('write');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section, onClose]);

  if (!section) return null;

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange({ ...section, bodyMd: `${section.bodyMd}${section.bodyMd ? '\n' : ''}${snippet}` });
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = `${section.bodyMd.slice(0, start)}${snippet}${section.bodyMd.slice(end)}`;
    onChange({ ...section, bodyMd: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const wordCount = section.bodyMd.trim() ? section.bodyMd.trim().split(/\s+/).length : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="section-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-lg border border-console-line bg-console text-console-text shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-console-line px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-xs font-semibold text-emerald">
              {index !== null ? `Section ${String(index + 1).padStart(2, '0')}` : 'Section'}
            </span>
            <select
              value={section.kind}
              aria-label="Section kind"
              onChange={(e) => onChange({ ...section, kind: e.target.value as SectionKind })}
              className="rounded border border-console-line bg-console-input px-2.5 py-1.5 font-mono text-xs text-console-text"
            >
              <option value="problem">problem</option>
              <option value="approach">approach</option>
              <option value="architecture">architecture</option>
              <option value="outcome">outcome</option>
              <option value="custom">custom</option>
            </select>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-emerald px-4 py-1.5 font-mono text-xs font-semibold text-console-bg hover:bg-emerald/90"
          >
            Done
          </button>
        </div>

        {/* Title + Toolbar */}
        <div className="space-y-3 border-b border-console-line bg-console-elevated px-5 py-3">
          <div>
            <label htmlFor="section-modal-title" className="mb-1 block font-mono text-[10px] uppercase tracking-[0.14em] text-console-dim">
              Section Title
            </label>
            <input
              id="section-modal-title"
              value={section.title}
              onChange={(e) => onChange({ ...section, title: e.target.value })}
              placeholder="Section title"
              className="w-full rounded border border-console-line bg-console-input px-3 py-2 text-base font-medium text-console-text"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTab('write')}
                className={`rounded px-3 py-1 font-mono text-xs ${
                  tab === 'write'
                    ? 'bg-emerald/15 font-semibold text-emerald'
                    : 'text-console-muted hover:text-console-text'
                }`}
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`rounded px-3 py-1 font-mono text-xs ${
                  tab === 'preview'
                    ? 'bg-emerald/15 font-semibold text-emerald'
                    : 'text-console-muted hover:text-console-text'
                }`}
              >
                Preview
              </button>
            </div>

            {tab === 'write' && (
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => insertSnippet('**bold**')}
                  className="rounded border border-console-line bg-console px-2 py-1 text-console-muted hover:text-console-text"
                >
                  Bold
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n- Item 1\n- Item 2\n')}
                  className="rounded border border-console-line bg-console px-2 py-1 text-console-muted hover:text-console-text"
                >
                  List
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet('\n```ts\n\n```\n')}
                  className="rounded border border-console-line bg-console px-2 py-1 text-console-muted hover:text-console-text"
                >
                  Code
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertSnippet('\n| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |\n')
                  }
                  className="rounded border border-console-line bg-console px-2 py-1 text-console-muted hover:text-console-text"
                >
                  Table
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'write' ? (
            <textarea
              ref={textareaRef}
              value={section.bodyMd}
              onChange={(e) => onChange({ ...section, bodyMd: e.target.value })}
              placeholder="Write section content in Markdown…"
              className="h-full min-h-[300px] w-full resize-none rounded border border-console-line bg-console-input p-4 font-mono text-sm leading-relaxed text-console-text focus:border-emerald/50 focus:outline-none"
            />
          ) : section.bodyMd.trim() ? (
            <div className="editorial-copy max-w-none rounded border border-console-line bg-console-input p-5">
              <Markdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeSanitize]}
                components={{
                  table: ({ children }) => (
                    <div className="my-4 w-full overflow-x-auto border border-console-line">
                      <table className="w-max min-w-full border-collapse">{children}</table>
                    </div>
                  ),
                }}
              >
                {section.bodyMd}
              </Markdown>
            </div>
          ) : (
            <p className="py-12 text-center font-mono text-xs text-console-dim">
              Nothing to preview yet. Switch to Write to add Markdown content.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-console-line px-5 py-2.5 font-mono text-[11px] text-console-dim">
          <span>{wordCount} words · {section.bodyMd.length} chars</span>
          <span>Changes apply to the draft — remember to click Save Draft when finished.</span>
        </div>
      </div>
    </div>
  );
}
