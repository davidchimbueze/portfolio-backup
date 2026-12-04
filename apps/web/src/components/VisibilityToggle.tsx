'use client';

import type { ProjectVisibility } from '@portfolio/shared';

interface VisibilityToggleProps {
  value: ProjectVisibility;
  disabled?: boolean;
  onChange: (next: ProjectVisibility) => void;
}

export function VisibilityToggle({ value, disabled, onChange }: VisibilityToggleProps) {
  const isPublic = value === 'public';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isPublic}
      aria-label={`Project visibility: ${value}`}
      disabled={disabled}
      onClick={() => onChange(isPublic ? 'private' : 'public')}
      className={`inline-flex min-h-[38px] items-center gap-2 rounded border px-2.5 py-1 font-mono text-xs font-semibold transition-colors disabled:opacity-50 ${
        isPublic
          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
          : 'border-[#232834] bg-[#171b23] text-gray-300'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${isPublic ? 'bg-emerald-400' : 'bg-gray-500'}`}
        aria-hidden="true"
      />
      {isPublic ? 'Public' : 'Private'}
    </button>
  );
}
