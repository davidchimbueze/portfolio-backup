'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useAdminTheme, type AdminTheme } from './AdminThemeProvider';

const OPTIONS: Array<{ value: AdminTheme; label: string; Icon: typeof Sun }> = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

export function AdminThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useAdminTheme();

  return (
    <div className={compact ? '' : 'w-full'}>
      {!compact && (
        <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-console-dim">Theme</p>
      )}
      <div
        role="group"
        aria-label="Dashboard theme"
        className={`flex items-center gap-1 ${compact ? 'flex-col' : 'mt-2'}`}
      >
        {OPTIONS.map(({ value, label, Icon }) => {
          const active = theme === value;
          return (
            <button
              key={value}
              type="button"
              aria-label={`${label} theme`}
              aria-pressed={active}
              title={`${label} theme`}
              onClick={() => setTheme(value)}
              className={`flex min-h-[28px] items-center justify-center gap-1.5 rounded-[2px] border transition-colors ${
                compact ? 'h-7 w-7' : 'h-8 flex-1 px-1.5'
              } ${
                active
                  ? 'border-console-text/40 bg-console-elevated text-console-text'
                  : 'border-console-line text-console-dim hover:border-console-text/30 hover:text-console-text'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {!compact && (
                <span className="font-mono text-[8px] uppercase tracking-[0.08em]">{label}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
