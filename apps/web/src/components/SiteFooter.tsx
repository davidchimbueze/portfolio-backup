import Link from 'next/link';
import { resolvePublicLayout, type SiteSettingsDTO } from '@portfolio/shared';

export function SiteFooter({ site }: { site: SiteSettingsDTO }) {
  const year = new Date().getFullYear();
  const layout = resolvePublicLayout(site.publicLayout);
  const copyrightText = layout.footer.copyrightText.trim() || `© ${year} ${site.ownerName}`;
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 py-5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted sm:px-10 lg:px-20">
        <span className="text-secondary">{copyrightText}</span>
        <div className="flex items-center gap-5">
          {(layout.footer.showAdminLink ?? true) && (
            <Link href="/admin" className="text-muted transition-colors hover:text-accent">
              {layout.footer.adminLinkLabel || 'Console'}
            </Link>
          )}
          {layout.footer.showBackToTop && (
            <Link href="/#work" className="text-secondary transition-colors hover:text-accent">
              {layout.footer.backToTopLabel}
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
