'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiProxyFetch } from '@/lib/api';

const NAV = [
  { href: '/admin', label: 'Overview', match: (p: string) => p === '/admin' },
  { href: '/admin#repositories', label: 'Repositories', match: (p: string) => p === '/admin' || p.startsWith('/admin/projects') },
  { href: '/admin/snapshots', label: 'Snapshots', match: (p: string) => p.startsWith('/admin/snapshots') },
  { href: '/admin/media', label: 'Media', match: (p: string) => p.startsWith('/admin/media') },
  { href: '/admin/writing', label: 'Writing', match: (p: string) => p.startsWith('/admin/writing') },
  { href: '/admin/settings', label: 'Settings', match: (p: string) => p.startsWith('/admin/settings') },
];

const BREADCRUMB: Record<string, string> = {
  '/admin': 'Overview',
  '/admin/snapshots': 'Snapshots',
  '/admin/media': 'Media',
  '/admin/writing': 'Writing',
  '/admin/settings': 'Settings',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  const handleLogout = async () => {
    await apiProxyFetch('auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/admin/login');
  };

  const section = pathname.startsWith('/admin/projects')
    ? 'Repository'
    : (BREADCRUMB[pathname] ?? 'Console');

  return (
    <div className="min-h-screen bg-console-bg text-console-text lg:flex">
      <aside className="w-full shrink-0 border-b border-console-line bg-console lg:flex lg:w-[240px] lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4 lg:py-5">
          <Link href="/admin" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center bg-emerald font-mono text-[10px] font-bold text-console-bg">
              CD
            </span>
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-console-text">Console</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded border border-console-line px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-console-muted hover:text-console-text lg:hidden"
          >
            Logout
          </button>
        </div>

        <nav aria-label="Console" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:mt-2 lg:flex-col lg:overflow-visible lg:px-3">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`relative flex min-h-[36px] shrink-0 items-center gap-2.5 rounded-[2px] px-3 py-2 text-[13px] transition-colors ${
                  active
                    ? 'bg-console-elevated text-console-text'
                    : 'text-console-muted hover:bg-console-elevated/60 hover:text-console-text'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 bg-emerald" aria-hidden="true" />
                )}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden px-5 pb-4 pt-6 lg:block">
          <p className="font-mono text-[8.5px] uppercase tracking-[0.18em] text-console-dim">System</p>
          <ul className="mt-3 space-y-2 font-mono text-[10px] uppercase tracking-[0.1em] text-console-muted">
            <li>Backup engine</li>
            <li>Passkey auth</li>
          </ul>
        </div>

        <div className="mt-auto hidden border-t border-console-line lg:block">
          <Link
            href="/"
            className="flex items-center justify-between px-5 py-3 font-mono text-[9px] uppercase tracking-[0.16em] text-console-muted transition-colors hover:text-emerald"
          >
            View public site <span aria-hidden="true">↗</span>
          </Link>
          <div className="flex items-center gap-2.5 border-t border-console-line px-5 py-3">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-console-line font-mono text-[9px] text-console-dim">
              CD
            </span>
            <div>
              <p className="text-[11px] text-console-text">Portfolio Owner</p>
              <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-console-dim">Owner</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="ml-auto font-mono text-[8px] uppercase tracking-[0.12em] text-console-dim transition-colors hover:text-danger"
            >
              Exit
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-4 border-b border-console-line px-5 py-3.5 sm:px-8">
          <p className="truncate font-mono text-[9px] uppercase tracking-[0.16em] text-console-dim">
            Console <span className="text-console-line">/</span>{' '}
            <span className="text-console-muted">{section}</span>
          </p>
          <span className="flex shrink-0 items-center gap-2 font-mono text-[8.5px] uppercase tracking-[0.14em] text-console-dim">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden="true" />
            Session active
          </span>
        </div>
        <div className="px-5 py-6 sm:px-8 sm:py-8">{children}</div>
      </div>
    </div>
  );
}
