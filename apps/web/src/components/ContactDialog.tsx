'use client';

import { useEffect, useRef, useState } from 'react';
import { resolvePublicLayout, type SiteSettingsDTO } from '@portfolio/shared';

export function ContactDialog({
  site,
  open,
  onClose,
}: {
  site: SiteSettingsDTO;
  open: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }

    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyEmail = async () => {
    if (!site.emailPublic) return;
    try {
      await navigator.clipboard.writeText(site.emailPublic);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const dialogCopy = resolvePublicLayout(site.publicLayout).contactDialog!;

  const availability =
    site.availabilityStatus === 'open'
      ? 'Open to roles'
      : site.availabilityStatus === 'limited'
        ? 'Limited availability'
        : 'Unavailable';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="contact-dialog-title"
      className="contact-dialog m-auto max-h-[90dvh] w-[min(92vw,600px)] overflow-hidden border border-rule bg-paper p-0 text-ink shadow-2xl max-sm:m-0 max-sm:h-[100dvh] max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:border-0"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90dvh] overflow-y-auto p-6 sm:p-8 max-sm:max-h-none max-sm:min-h-full">
        <div className="flex items-start justify-between gap-5 border-b border-rule pb-5">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-accent">
              {dialogCopy.eyebrow}
            </p>
            <h2
              id="contact-dialog-title"
              className="mt-2 font-display text-[clamp(2rem,5vw,2.8rem)] leading-none text-ink"
            >
              {dialogCopy.heading}
            </h2>
            <p className="mt-3 max-w-[38ch] text-sm leading-relaxed text-secondary">
              {dialogCopy.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="min-h-[32px] shrink-0 border border-rule px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-ink hover:text-ink"
          >
            Close
          </button>
        </div>

        {site.emailPublic && (
          <div className="mt-6 border border-rule bg-paper-deep/60 p-4">
            <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">Email</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={`mailto:${site.emailPublic}`}
                className="break-all font-display text-xl leading-tight text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
              >
                {site.emailPublic}
              </a>
              <button
                type="button"
                onClick={copyEmail}
                className="min-h-[30px] border border-rule px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-secondary transition-colors hover:border-ink hover:text-ink"
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p aria-live="polite" className="sr-only">
              {copied ? 'Email address copied.' : ''}
            </p>
          </div>
        )}

        {site.bookingUrl && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border border-rule bg-paper-deep/60 p-4">
            <div>
              <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">Schedule</p>
              <p className="mt-1 font-display text-xl leading-tight text-ink">Book a time directly</p>
            </div>
            <a
              href={site.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center rounded-[2px] bg-accent px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-surface transition-colors hover:bg-accent-hover"
            >
              {dialogCopy.bookCallLabel} <span aria-hidden="true" className="ml-1.5">↗</span>
            </a>
          </div>
        )}

        {site.contactLinks.length > 0 && (
          <div className="mt-7">
            <p className="font-mono text-[8.5px] uppercase tracking-[0.16em] text-muted">
              {dialogCopy.elsewhereLabel}
            </p>
            <ul className="mt-2 divide-y divide-rule border-y border-rule">
              {site.contactLinks.map((link) => (
                <li key={`${link.label}-${link.url}`}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-wrap items-baseline justify-between gap-2 py-3"
                  >
                    <span className="font-display text-xl leading-tight text-ink transition-colors group-hover:text-accent">
                      {link.label}
                    </span>
                    <span className="max-w-full break-all font-mono text-[9px] uppercase tracking-[0.1em] text-muted transition-colors group-hover:text-accent">
                      {displayUrl(link.url)} ↗
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-7 flex items-center gap-2 border-t border-rule pt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-secondary">
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
              site.availabilityStatus === 'unavailable' ? 'bg-muted' : 'bg-open'
            }`}
            aria-hidden="true"
          />
          {site.availabilityNote || availability}
        </div>
      </div>
    </dialog>
  );
}

function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}
