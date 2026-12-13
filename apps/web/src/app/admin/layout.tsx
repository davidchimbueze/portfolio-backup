'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Menu } from 'lucide-react';
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminThemeProvider } from '@/components/admin/AdminThemeProvider';
import { apiProxyFetch } from '@/lib/api';

const BREADCRUMB: Record<string, string> = {
  '/admin': 'Overview',
  '/admin/repositories': 'Repositories',
  '/admin/snapshots': 'Backups',
  '/admin/media': 'Media',
  '/admin/writing': 'Writing',
  '/admin/site': 'Site settings',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ownerName, setOwnerName] = useState('');

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (pathname === '/admin/login' || ownerName) return;
    let active = true;
    apiProxyFetch<{ ownerName?: string }>('admin/settings')
      .then((data) => {
        if (active) setOwnerName(data.ownerName ?? '');
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pathname, ownerName]);

  if (pathname === '/admin/login') {
    return <AdminThemeProvider>{children}</AdminThemeProvider>;
  }

  const handleLogout = async () => {
    await apiProxyFetch('auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/admin/login');
  };

  const section = pathname.startsWith('/admin/projects')
    ? 'Repository'
    : pathname.startsWith('/admin/site')
      ? 'Site settings'
      : (BREADCRUMB[pathname] ?? 'Console');

  return (
    <AdminThemeProvider>
      <div className="min-h-screen bg-console-bg text-console-text lg:flex">
        <AdminSidebar
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onLogout={handleLogout}
          ownerName={ownerName}
        />

        <div className="min-w-0 flex-1">
          <div className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-console-line bg-console/95 px-4 py-3 backdrop-blur sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                aria-expanded={mobileOpen}
                className="flex h-8 w-8 shrink-0 items-center justify-center border border-console-line text-console-muted transition-colors hover:border-console-text/30 hover:text-console-text lg:hidden"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <p className="truncate font-mono text-[9px] uppercase tracking-[0.16em] text-console-dim">
                Console <span className="text-console-line">/</span>{' '}
                <span className="text-console-muted">{section}</span>
              </p>
            </div>
            <span className="hidden shrink-0 items-center gap-2 font-mono text-[8.5px] uppercase tracking-[0.14em] text-console-dim sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald" aria-hidden="true" />
              Session active
            </span>
          </div>
          <div className="px-4 py-6 sm:px-8 sm:py-8">{children}</div>
        </div>
      </div>
    </AdminThemeProvider>
  );
}
