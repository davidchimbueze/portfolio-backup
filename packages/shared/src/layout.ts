export type PublicSectionId = 'hero' | 'about' | 'work' | 'index' | 'writing' | 'contact';

export interface PublicNavItem {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
}

export interface PublicSectionConfig {
  id: PublicSectionId;
  enabled: boolean;
  eyebrow?: string;
  heading?: string;
  primaryCtaLabel?: string;
  primaryCtaHref?: string;
  secondaryCtaLabel?: string;
  showSecondaryCta?: boolean;
  showPortrait?: boolean;
  showAvailability?: boolean;
  showSkills?: boolean;
  showSocialLinks?: boolean;
  itemLimit?: number;
}

export interface PublicHeaderConfig {
  showHeadline: boolean;
  showAvailability: boolean;
  showContactButton: boolean;
  contactButtonLabel: string;
  navItems: PublicNavItem[];
}

export interface PublicFooterConfig {
  copyrightText: string;
  showBackToTop: boolean;
  backToTopLabel: string;
  showAdminLink?: boolean;
  adminLinkLabel?: string;
}

export interface PublicWritingPageConfig {
  eyebrow: string;
  heading: string;
  subtitle: string;
}

export interface PublicContactDialogConfig {
  eyebrow: string;
  heading: string;
  subtitle: string;
  elsewhereLabel: string;
  bookCallLabel: string;
}

export interface PublicLayoutConfig {
  sections: PublicSectionConfig[];
  header: PublicHeaderConfig;
  footer: PublicFooterConfig;
  writingPage?: PublicWritingPageConfig;
  contactDialog?: PublicContactDialogConfig;
}

export const DEFAULT_PUBLIC_SECTIONS: PublicSectionConfig[] = [
  {
    id: 'hero',
    enabled: true,
    primaryCtaLabel: 'View selected work',
    primaryCtaHref: '#work',
    secondaryCtaLabel: 'Read the case study',
    showSecondaryCta: true,
    showPortrait: true,
    showAvailability: true,
  },
  {
    id: 'about',
    enabled: true,
    eyebrow: 'About',
    heading: '',
    showSkills: true,
  },
  {
    id: 'work',
    enabled: true,
    eyebrow: 'Selected work',
    heading: 'Built to be used.',
    itemLimit: 3,
  },
  {
    id: 'index',
    enabled: true,
    eyebrow: 'Project index',
    heading: 'Every repository, indexed.',
  },
  {
    id: 'writing',
    enabled: true,
    eyebrow: 'Writing',
    heading: 'Engineering notes.',
    itemLimit: 4,
  },
  {
    id: 'contact',
    enabled: true,
    eyebrow: 'Contact',
    heading: 'Let’s build together.',
    primaryCtaLabel: 'Start a conversation',
    showSocialLinks: true,
  },
];

export const DEFAULT_PUBLIC_LAYOUT: PublicLayoutConfig = {
  sections: DEFAULT_PUBLIC_SECTIONS,
  header: {
    showHeadline: true,
    showAvailability: true,
    showContactButton: true,
    contactButtonLabel: 'Contact',
    navItems: [
      { id: 'work', label: 'Work', href: '/#work', enabled: true },
      { id: 'index', label: 'Index', href: '/#index', enabled: true },
      { id: 'writing', label: 'Writing', href: '/writing', enabled: true },
    ],
  },
  footer: {
    copyrightText: '',
    showBackToTop: true,
    backToTopLabel: 'Back to top ↑',
    showAdminLink: true,
    adminLinkLabel: 'Console',
  },
  writingPage: {
    eyebrow: 'Writing',
    heading: 'Notes, in public.',
    subtitle: 'Longer-form thinking on forecasting, agent tooling and infrastructure.',
  },
  contactDialog: {
    eyebrow: 'Contact',
    heading: 'Let’s talk.',
    subtitle: 'Tell me what you are building, or send a note about a role.',
    elsewhereLabel: 'Elsewhere',
    bookCallLabel: 'Book a call',
  },
};

/**
 * Merges a stored or partial public layout config with DEFAULT_PUBLIC_LAYOUT,
 * ensuring all known sections and required header/footer fields are present.
 */
export function resolvePublicLayout(raw?: Partial<PublicLayoutConfig> | null): PublicLayoutConfig {
  const defaultById = new Map(DEFAULT_PUBLIC_SECTIONS.map((s) => [s.id, s]));
  const seen = new Set<PublicSectionId>();
  const resolvedSections: PublicSectionConfig[] = [];

  if (Array.isArray(raw?.sections)) {
    for (const item of raw.sections) {
      if (!item || typeof item.id !== 'string') continue;
      const base = defaultById.get(item.id);
      if (!base || seen.has(item.id)) continue;
      seen.add(item.id);
      resolvedSections.push({ ...base, ...item });
    }
  }

  for (const base of DEFAULT_PUBLIC_SECTIONS) {
    if (!seen.has(base.id)) {
      resolvedSections.push({ ...base });
    }
  }

  const rawHeader = raw?.header;
  const rawNav = Array.isArray(rawHeader?.navItems) ? rawHeader.navItems : null;

  return {
    sections: resolvedSections,
    header: {
      showHeadline: rawHeader?.showHeadline ?? DEFAULT_PUBLIC_LAYOUT.header.showHeadline,
      showAvailability: rawHeader?.showAvailability ?? DEFAULT_PUBLIC_LAYOUT.header.showAvailability,
      showContactButton: rawHeader?.showContactButton ?? DEFAULT_PUBLIC_LAYOUT.header.showContactButton,
      contactButtonLabel:
        rawHeader?.contactButtonLabel?.trim() || DEFAULT_PUBLIC_LAYOUT.header.contactButtonLabel,
      navItems:
        rawNav && rawNav.length > 0
          ? rawNav.map((item) => ({
              id: item.id,
              label: item.label,
              href: item.href,
              enabled: item.enabled ?? true,
            }))
          : DEFAULT_PUBLIC_LAYOUT.header.navItems.map((item) => ({ ...item })),
    },
    footer: {
      copyrightText: raw?.footer?.copyrightText ?? DEFAULT_PUBLIC_LAYOUT.footer.copyrightText,
      showBackToTop: raw?.footer?.showBackToTop ?? DEFAULT_PUBLIC_LAYOUT.footer.showBackToTop,
      backToTopLabel:
        raw?.footer?.backToTopLabel?.trim() || DEFAULT_PUBLIC_LAYOUT.footer.backToTopLabel,
      showAdminLink: raw?.footer?.showAdminLink ?? DEFAULT_PUBLIC_LAYOUT.footer.showAdminLink,
      adminLinkLabel:
        raw?.footer?.adminLinkLabel?.trim() || DEFAULT_PUBLIC_LAYOUT.footer.adminLinkLabel,
    },
    writingPage: {
      eyebrow:
        raw?.writingPage?.eyebrow?.trim() || DEFAULT_PUBLIC_LAYOUT.writingPage!.eyebrow,
      heading:
        raw?.writingPage?.heading?.trim() || DEFAULT_PUBLIC_LAYOUT.writingPage!.heading,
      subtitle:
        raw?.writingPage?.subtitle?.trim() || DEFAULT_PUBLIC_LAYOUT.writingPage!.subtitle,
    },
    contactDialog: {
      eyebrow:
        raw?.contactDialog?.eyebrow?.trim() || DEFAULT_PUBLIC_LAYOUT.contactDialog!.eyebrow,
      heading:
        raw?.contactDialog?.heading?.trim() || DEFAULT_PUBLIC_LAYOUT.contactDialog!.heading,
      subtitle:
        raw?.contactDialog?.subtitle?.trim() || DEFAULT_PUBLIC_LAYOUT.contactDialog!.subtitle,
      elsewhereLabel:
        raw?.contactDialog?.elsewhereLabel?.trim() ||
        DEFAULT_PUBLIC_LAYOUT.contactDialog!.elsewhereLabel,
      bookCallLabel:
        raw?.contactDialog?.bookCallLabel?.trim() ||
        DEFAULT_PUBLIC_LAYOUT.contactDialog!.bookCallLabel,
    },
  };
}
