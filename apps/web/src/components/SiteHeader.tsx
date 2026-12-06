import Link from 'next/link';
import type { SiteSettingsDTO } from '@portfolio/shared';

const NAV = [
  { label: 'Work', href: '/#work', key: 'work' },
  { label: 'Index', href: '/#index', key: 'index' },
  { label: 'Writing', href: '/writing', key: 'writing' },
  { label: 'Approach', href: '/#approach', key: 'approach' },
] as const;

export function SiteHeader({
  site,
  active,
}: {
  site: SiteSettingsDTO;
  active?: (typeof NAV)[number]['key'];
}) {
  const availability =
    site.availabilityStatus === 'open'
      ? 'Open to roles'
      : site.availabilityStatus === 'limited'
        ? 'Limited availability'
        : 'Unavailable';

  const contactHref = site.emailPublic
    ? `mailto:${site.emailPublic}`
    : site.bookingUrl || '/#contact';

  return (
    <header className="border-b border-rule">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-10 lg:px-20">
        <Link href="/" className="group flex items-baseline gap-3">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink">
            {site.ownerName}
          </span>
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.16em] text-muted sm:inline">
            AI &amp; Software Engineer
          </span>
        </Link>

        <div className="flex items-center gap-6">
          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active === item.key ? 'page' : undefined}
                className={`font-mono text-[10px] uppercase tracking-[0.16em] transition-colors hover:text-accent ${
                  active === item.key ? 'text-ink' : 'text-secondary'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <span className="hidden items-center gap-2 sm:inline-flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                site.availabilityStatus === 'unavailable' ? 'bg-muted' : 'bg-open'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-secondary">
              {site.availabilityNote || availability}
            </span>
          </span>

          <Link
            href={contactHref}
            className="inline-flex min-h-[34px] items-center rounded-[2px] bg-ink px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-paper transition-colors hover:bg-accent"
          >
            Contact
          </Link>
        </div>
      </div>
    </header>
  );
}
