'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { apiProxyFetch } from '@/lib/api';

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

  const navItems = [
    { href: '/admin', label: 'Dashboard' },
    { href: '/admin/writing', label: 'Writing / Blog' },
    { href: '/admin/settings', label: 'Profile & Settings' },
  ];

  return (
    <div className="min-h-screen bg-[#090b0e] text-gray-100 md:flex">
      <aside className="w-full border-b border-[#232834] bg-[#11141a] p-4 md:w-60 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between md:block">
          <div>
            <Link href="/admin" className="font-mono text-sm font-bold text-emerald-400">
              ~/admin/studio
            </Link>
            <p className="mt-0.5 font-mono text-[11px] text-gray-500">Owner Console</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded border border-[#232834] px-2.5 py-1 font-mono text-xs text-gray-400 hover:text-gray-100 md:hidden"
          >
            Logout
          </button>
        </div>

        <nav aria-label="Admin navigation" className="mt-4 flex flex-wrap gap-1 md:mt-8 md:flex-col">
          {navItems.map((item) => {
            const active = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`min-h-[40px] flex items-center rounded px-3 py-2 font-mono text-xs transition-colors ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'text-gray-400 hover:bg-[#171b23] hover:text-gray-100'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/"
            className="min-h-[40px] flex items-center rounded px-3 py-2 font-mono text-xs text-gray-400 hover:bg-[#171b23] hover:text-emerald-400"
          >
            Public Portfolio ↗
          </Link>
        </nav>

        <div className="mt-8 hidden border-t border-[#232834] pt-4 md:block">
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[40px] w-full rounded border border-[#232834] px-3 py-2 text-left font-mono text-xs text-gray-400 hover:border-red-500/40 hover:text-red-300"
          >
            Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 p-4 sm:p-8">{children}</div>
    </div>
  );
}
