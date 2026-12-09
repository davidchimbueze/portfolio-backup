'use client';

import { useEffect, useRef, useState } from 'react';

export interface SnapshotDownloadInfo {
  downloadUrl: string;
  filename: string;
  expiresInSeconds: number;
}

interface Props {
  info: SnapshotDownloadInfo | null;
  repoName: string;
  onClose: () => void;
}

/**
 * Shows the presigned download link together with the three commands that turn
 * the bundle into a working repository. The old GitHub account is never needed.
 */
export function SnapshotRestoreDialog({ info, repoName, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const open = info !== null;

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!info) return null;

  const filename = info.filename;
  const folder = repoName.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const commands = [
    `git bundle verify "${filename}"`,
    `git clone "${filename}" ${folder}`,
    `cd ${folder} && git remote add origin <new-repo-url> && git push origin --all --tags`,
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(commands.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[640px] border border-console-line bg-console p-5 text-console-text shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="restore-dialog-title" className="font-display text-2xl leading-tight">
              Restore {repoName}
            </h2>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-console-dim">
              Git bundle · link valid for {Math.round(info.expiresInSeconds / 60)} minutes
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-h-[32px] border border-console-line px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-console-muted hover:border-emerald/50 hover:text-emerald"
          >
            Close
          </button>
        </div>

        <a
          href={info.downloadUrl}
          className="mt-5 inline-flex min-h-[38px] items-center rounded-[2px] bg-emerald px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-console-bg hover:bg-emerald/90"
        >
          Download {filename}
        </a>

        <div className="mt-5 border border-console-line bg-console-elevated p-3">
          <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-console-dim">
            Three commands, any machine with Git
          </p>
          <ol className="mt-3 space-y-2">
            {commands.map((command, index) => (
              <li key={command} className="flex gap-2 font-mono text-[11px] leading-relaxed text-console-muted">
                <span className="text-console-dim">{index + 1}.</span>
                <code className="break-all text-console-text">{command}</code>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => void copy()}
            className="mt-3 min-h-[30px] border border-console-line px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.1em] text-console-muted hover:border-emerald/50 hover:text-emerald"
          >
            {copied ? 'Copied' : 'Copy commands'}
          </button>
        </div>

        <p className="mt-4 font-mono text-[9px] leading-relaxed text-console-dim">
          The bundle contains branches, tags and full history. The old GitHub account is not needed.
          Issues, pull requests, releases and settings are not part of a Git bundle.
        </p>
      </div>
    </div>
  );
}
