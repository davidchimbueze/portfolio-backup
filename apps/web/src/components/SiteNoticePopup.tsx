'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicPostDTO } from '@portfolio/shared';
import { noticeDismissKey } from '@portfolio/shared';

const DISMISS_KEY = 'site-notice-dismissed';

/**
 * Promotes the newest enabled notice as a dismissible dialog on public pages.
 * Dismissal is remembered per notice version (`id` + `updatedAt`), so editing
 * or replacing a notice shows it again.
 */
export function SiteNoticePopup({ notice }: { notice: PublicPostDTO | null }) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const version = notice ? noticeDismissKey(notice) : '';
  const onNoticePage = notice ? pathname === `/writing/${notice.slug}` : false;
  const suppressed = pathname.startsWith('/admin') || onNoticePage;

  const rememberDismissal = useCallback(() => {
    if (!version) return;
    try {
      window.localStorage.setItem(DISMISS_KEY, version);
    } catch {
      // Storage can be unavailable in private modes; the popup simply returns.
    }
  }, [version]);

  const dismiss = useCallback(() => {
    rememberDismissal();
    dialogRef.current?.close();
  }, [rememberDismissal]);

  useEffect(() => {
    if (!notice || suppressed) return;
    let dismissed: string | null = null;
    try {
      dismissed = window.localStorage.getItem(DISMISS_KEY);
    } catch {
      dismissed = null;
    }
    if (dismissed === version) return;

    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    setOpen(true);
  }, [notice, suppressed, version]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (suppressed && dialogRef.current?.open) {
      dialogRef.current.close();
    }
  }, [suppressed]);

  if (!notice) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="site-notice-title"
      onClick={(event) => {
        // Any click on the backdrop (the dialog element itself) closes it.
        if (event.target === dialogRef.current) dismiss();
      }}
      onClose={() => {
        rememberDismissal();
        setOpen(false);
      }}
      className="m-auto w-[min(92vw,560px)] rounded-sm border border-rule bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/45 backdrop:backdrop-blur-[1px]"
    >
      <div className="border-b border-rule px-6 pb-4 pt-5 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">Notice</span>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss notice"
            className="-mr-2 flex h-8 w-8 items-center justify-center rounded-sm text-muted transition-colors hover:text-ink focus-visible:outline-accent"
          >
            <span aria-hidden="true" className="text-lg leading-none">
              ×
            </span>
          </button>
        </div>
        <h2
          id="site-notice-title"
          className="mt-2 font-display text-[clamp(1.6rem,3.4vw,2.1rem)] leading-tight text-ink"
        >
          {notice.title}
        </h2>
      </div>

      <div className="px-6 py-5 sm:px-8">
        {notice.summary && (
          <p className="text-[15px] leading-relaxed text-secondary">{notice.summary}</p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/writing/${notice.slug}`}
            onClick={dismiss}
            className="inline-flex min-h-[40px] items-center bg-ink px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-paper transition-colors hover:bg-accent"
          >
            Read notice
          </Link>
          <button
            type="button"
            onClick={dismiss}
            className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
          >
            Dismiss
          </button>
        </div>
      </div>
    </dialog>
  );
}
