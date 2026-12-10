'use client';

import { useCallback, useState, type ReactNode } from 'react';
import type { SiteSettingsDTO } from '@portfolio/shared';
import { ContactDialog } from './ContactDialog';

export function ContactTrigger({
  site,
  className,
  children,
}: {
  site: SiteSettingsDTO;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={className}
      >
        {children}
      </button>
      <ContactDialog site={site} open={open} onClose={close} />
    </>
  );
}
