'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { SiteSettingsDTO } from '@portfolio/shared';
import { ContactDialog } from './ContactDialog';

const NAV = [
  { label: 'Work', href: '/#work', key: 'work' },
  { label: 'Index', href: '/#index', key: 'index' },
  { label: 'Writing', href: '/writing', key: 'writing' },
] as const;

export function SiteHeader({
  site,
  active,
}: {
  site: SiteSettingsDTO;
  active?: (typeof NAV)[number]['key'];
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const closeContact = useCallback(() => setContactOpen(false), []);

  const availability =
    site.availabilityStatus === 'open'
      ? 'Open to roles'
      : site.availabilityStatus === 'limited'
        ? 'Limited availability'
        : 'Unavailable';

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const openContact = () => {
    setMenuOpen(false);
    setContactOpen(true);
  };

  return (
    <header className="border-b border-rule">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-5 py-4 sm:px-10 lg:px-20">
        <Link href="/" className="group flex min-w-0 items-baseline gap-3">
          <span className="truncate font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink">
            {site.ownerName}
          </span>
          <span className="hidden whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.16em] text-muted lg:inline">
            {site.headline}
          </span>
        </Link>

        <div className="hidden items-center gap-6 md:flex">
          <nav aria-label="Primary" className="flex items-center gap-6">
            {NAV.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active === item.key ? 'page' : undefined}
                className={`relative font-mono text-[10px] uppercase tracking-[0.16em] transition-colors hover:text-accent ${
                  active === item.key
                    ? 'text-ink after:absolute after:-bottom-1.5 after:left-0 after:h-px after:w-full after:bg-accent'
                    : 'text-secondary'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <span className="hidden items-center gap-2 xl:inline-flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                site.availabilityStatus === 'unavailable' ? 'bg-muted' : 'bg-open'
              }`}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.14em] text-secondary">
              {availability}
            </span>
          </span>

          <button
            type="button"
            aria-haspopup="dialog"
            onClick={openContact}
            className="inline-flex min-h-[34px] items-center rounded-[2px] bg-ink px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-paper transition-colors hover:bg-accent"
          >
            Contact
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          className="min-h-[34px] border border-rule px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink transition-colors hover:border-ink md:hidden"
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </div>

      {menuOpen && (
        <div id="mobile-nav" className="border-t border-rule px-5 py-4 sm:px-10 md:hidden">
          <nav aria-label="Primary mobile" className="flex flex-col divide-y divide-rule border-y border-rule">
            {NAV.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                aria-current={active === item.key ? 'page' : undefined}
                className={`flex min-h-[44px] items-center justify-between py-2 font-display text-2xl ${
                  active === item.key ? 'text-accent' : 'text-ink'
                }`}
              >
                {item.label}
                <span aria-hidden="true" className="font-mono text-[10px] text-muted">
                  →
                </span>
              </Link>
            ))}
          </nav>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  site.availabilityStatus === 'unavailable' ? 'bg-muted' : 'bg-open'
                }`}
                aria-hidden="true"
              />
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-secondary">
                {availability}
              </span>
            </span>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={openContact}
              className="inline-flex min-h-[38px] items-center rounded-[2px] bg-ink px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-paper transition-colors hover:bg-accent"
            >
              Contact
            </button>
          </div>
        </div>
      )}

      <ContactDialog site={site} open={contactOpen} onClose={closeContact} />
    </header>
  );
}
