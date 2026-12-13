'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  Archive,
  ExternalLink,
  FolderGit2,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
  type LucideIcon,
} from 'lucide-react';
import { AdminThemeToggle } from './AdminThemeToggle';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Portfolio',
    items: [
      {
        href: '/admin',
        label: 'Overview',
        icon: LayoutDashboard,
        match: (pathname) => pathname === '/admin',
      },
      {
        href: '/admin/repositories',
        label: 'Repositories',
        icon: FolderGit2,
        match: (pathname) =>
          pathname.startsWith('/admin/repositories') || pathname.startsWith('/admin/projects'),
      },
      {
        href: '/admin/writing',
        label: 'Writing',
        icon: NotebookPen,
        match: (pathname) => pathname.startsWith('/admin/writing'),
      },
      {
        href: '/admin/structure',
        label: 'Public Layout',
        icon: LayoutTemplate,
        match: (pathname) => pathname.startsWith('/admin/structure'),
      },
      {
        href: '/admin/media',
        label: 'Media',
        icon: Images,
        match: (pathname) => pathname.startsWith('/admin/media'),
      },
    ],
  },
  {
    label: 'Operations',
    items: [
      {
        href: '/admin/snapshots',
        label: 'Snapshots',
        icon: Archive,
        match: (pathname) => pathname.startsWith('/admin/snapshots'),
      },
      {
        href: '/admin/settings',
        label: 'Settings',
        icon: Settings,
        match: (pathname) => pathname.startsWith('/admin/settings'),
      },
    ],
  },
];

const COLLAPSE_KEY = 'admin-sidebar-collapsed';

export function AdminSidebar({
  mobileOpen,
  onCloseMobile,
  onLogout,
  ownerName,
}: {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
  ownerName?: string;
}) {
  const displayName = ownerName?.trim() || 'Portfolio Owner';
  const initials =
    displayName
      .split(/\s+/)
      .map((word) => word[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'PO';
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === '1');
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [mobileOpen, onCloseMobile]);

  const toggleCollapsed = () => {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      return next;
    });
  };

  const content = (isCollapsed: boolean, isMobile: boolean) => (
    <>
      <div
        className={`flex items-center border-b border-console-line ${
          isCollapsed && !isMobile ? 'flex-col gap-2 px-2 py-4' : 'justify-between px-4 py-4'
        }`}
      >
        <Link
          href="/admin"
          onClick={isMobile ? onCloseMobile : undefined}
          className={`flex items-center gap-2.5 ${isCollapsed && !isMobile ? 'justify-center' : ''}`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-emerald font-mono text-[10px] font-bold text-console-bg">
            CD
          </span>
          {!(isCollapsed && !isMobile) && (
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-console-text">
              Console
            </span>
          )}
        </Link>

        {isMobile ? (
          <button
            ref={closeRef}
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="flex h-8 w-8 items-center justify-center border border-console-line text-console-muted transition-colors hover:text-console-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`flex h-7 w-7 items-center justify-center border border-console-line text-console-muted transition-colors hover:border-console-text/30 hover:text-console-text ${
              isCollapsed ? '' : 'ml-auto'
            }`}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <nav
        aria-label="Console"
        className={`flex-1 overflow-y-auto py-3 ${isCollapsed && !isMobile ? 'px-2' : 'px-3'}`}
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-4 last:mb-0">
            {!(isCollapsed && !isMobile) && (
              <p className="mb-1.5 px-2 font-mono text-[8px] uppercase tracking-[0.18em] text-console-dim">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = item.match(pathname);
                const Icon = item.icon;
                return (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={isMobile ? onCloseMobile : undefined}
                      aria-current={active ? 'page' : undefined}
                      title={isCollapsed && !isMobile ? item.label : undefined}
                      className={`relative flex min-h-[38px] items-center rounded-[2px] transition-colors ${
                        isCollapsed && !isMobile
                          ? 'justify-center px-0'
                          : 'gap-2.5 px-2.5'
                      } ${
                        active
                          ? 'bg-console-elevated text-console-text'
                          : 'text-console-muted hover:bg-console-elevated/60 hover:text-console-text'
                      }`}
                    >
                      {active && (
                        <span
                          className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 bg-emerald"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-emerald' : ''}`}
                        aria-hidden="true"
                      />
                      {!(isCollapsed && !isMobile) && (
                        <span className="text-[13px]">{item.label}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={`mt-auto border-t border-console-line ${isCollapsed && !isMobile ? 'px-2 py-3' : 'px-4 py-4'}`}>
        <AdminThemeToggle compact={isCollapsed && !isMobile} />

        <Link
          href="/"
          onClick={isMobile ? onCloseMobile : undefined}
          title={isCollapsed && !isMobile ? 'View public site' : undefined}
          className={`mt-3 flex items-center rounded-[2px] text-console-muted transition-colors hover:text-emerald ${
            isCollapsed && !isMobile
              ? 'justify-center py-2'
              : 'justify-between py-2 font-mono text-[9px] uppercase tracking-[0.16em]'
          }`}
        >
          {!(isCollapsed && !isMobile) && <span>View public site</span>}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <div
          className={`border-t border-console-line pt-3 ${
            isCollapsed && !isMobile ? 'flex flex-col items-center gap-2' : 'flex items-center gap-2.5'
          }`}
        >
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-console-line font-mono text-[9px] text-console-dim"
            title={isCollapsed && !isMobile ? `${displayName} · Owner` : undefined}
          >
            {initials}
          </span>
          {!(isCollapsed && !isMobile) && (
            <div className="min-w-0">
              <p className="truncate text-[11px] text-console-text">{displayName}</p>
              <p className="font-mono text-[8px] uppercase tracking-[0.16em] text-console-dim">
                Owner
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            title="Log out"
            className={`text-console-dim transition-colors hover:text-danger ${
              isCollapsed && !isMobile
                ? 'flex h-7 w-7 items-center justify-center'
                : 'ml-auto flex h-7 w-7 items-center justify-center'
            }`}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      <aside
        className={`hidden shrink-0 border-r border-console-line bg-console transition-[width] duration-200 lg:flex lg:flex-col ${
          collapsed ? 'w-[76px]' : 'w-[248px]'
        }`}
      >
        {content(collapsed, false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Console navigation"
            className="relative flex h-full w-[280px] max-w-[86vw] flex-col border-r border-console-line bg-console shadow-2xl"
          >
            {content(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
