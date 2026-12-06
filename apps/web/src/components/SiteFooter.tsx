import Link from 'next/link';
import type { SiteSettingsDTO } from '@portfolio/shared';

export function SiteFooter({ site }: { site: SiteSettingsDTO }) {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 py-5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted sm:px-10 lg:px-20">
        <span className="text-secondary">
          © {year} {site.ownerName}
        </span>
        <span className="hidden sm:inline">Built with Next.js + Neon</span>
        <span>Designed in Figma</span>
        <Link href="/#work" className="text-secondary transition-colors hover:text-accent">
          Back to top ↑
        </Link>
      </div>
    </footer>
  );
}
