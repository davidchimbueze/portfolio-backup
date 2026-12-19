'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/admin/site/profile', label: 'Profile' },
  { href: '/admin/site/appearance', label: 'Appearance' },
  { href: '/admin/site/layout', label: 'Layout' },
  { href: '/admin/site/integrations', label: 'Integrations' },
];

export default function SiteSettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="border-b border-console-line pb-4">
        <h1 className="font-display text-[2.2rem] leading-none text-console-text">Site settings.</h1>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-console-dim">
          Profile, search appearance, and public layout
        </p>
      </header>

      <nav aria-label="Site settings sections" className="flex flex-wrap border border-console-line bg-console">
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[40px] border-r border-console-line px-5 py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors last:border-r-0 ${
                active
                  ? 'bg-emerald text-console-bg'
                  : 'text-console-muted hover:bg-console-elevated hover:text-console-text'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
