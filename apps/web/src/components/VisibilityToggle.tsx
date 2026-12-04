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
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
        isPublic
          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
          : 'border-gray-300 bg-gray-100 text-gray-800'
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${isPublic ? 'bg-emerald-600' : 'bg-gray-500'}`}
        aria-hidden="true"
      />
      {isPublic ? 'Public' : 'Private'}
    </button>
  );
}
