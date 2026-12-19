import { z } from 'zod';
import { DEFAULT_PROJECT_CATEGORY } from './categories.js';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/svg+xml',
  'video/mp4',
  'application/pdf',
] as const;

export const MAX_MEDIA_SIZE_BYTES = 52_428_800; // 50 MB
/** Identity images are served in small editorial slots, so keep uploads tight. */
export const MAX_SITE_IMAGE_SIZE_BYTES = 8_388_608; // 8 MB
export const MAX_SITE_RESUME_SIZE_BYTES = 10_485_760; // 10 MB

/** Matches both 40-char SHA-1 and 64-char SHA-256 Git commit hashes. */
export const gitShaSchema = z
  .string()
  .regex(/^[0-9a-f]{40}([0-9a-f]{24})?$/i, 'Invalid Git commit SHA (expected 40 or 64 hex chars)');

export const branchRefsSchema = z.record(z.string().min(1), gitShaSchema);

export const slugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens');

export const contactLinkSchema = z.object({
  label: z.string().min(1).max(60),
  url: z.string().url(),
});

export const publicNavItemSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(60),
  href: z.string().min(1).max(300),
  enabled: z.boolean(),
});

export const publicSectionConfigSchema = z.object({
  id: z.enum(['hero', 'about', 'work', 'index', 'writing', 'contact']),
  enabled: z.boolean(),
  eyebrow: z.string().max(80).optional(),
  heading: z.string().max(160).optional(),
  primaryCtaLabel: z.string().max(80).optional(),
  primaryCtaHref: z.string().max(300).optional(),
  secondaryCtaLabel: z.string().max(80).optional(),
  showSecondaryCta: z.boolean().optional(),
  showPortrait: z.boolean().optional(),
  showAvailability: z.boolean().optional(),
  showSkills: z.boolean().optional(),
  showSocialLinks: z.boolean().optional(),
  itemLimit: z.number().int().min(0).max(20).optional(),
});

export const publicLayoutSchema = z.object({
  sections: z.array(publicSectionConfigSchema).min(1).max(10),
  header: z.object({
    showHeadline: z.boolean(),
    showAvailability: z.boolean(),
    showContactButton: z.boolean(),
    contactButtonLabel: z.string().min(1).max(60),
    navItems: z.array(publicNavItemSchema).max(12),
  }),
  footer: z.object({
    copyrightText: z.string().max(200),
    showBackToTop: z.boolean(),
    backToTopLabel: z.string().min(1).max(60),
    showAdminLink: z.boolean().optional(),
    adminLinkLabel: z.string().max(40).optional(),
  }),
  writingPage: z
    .object({
      eyebrow: z.string().max(80),
      heading: z.string().max(160),
      subtitle: z.string().max(300),
    })
    .optional(),
  contactDialog: z
    .object({
      eyebrow: z.string().max(80),
      heading: z.string().max(160),
      subtitle: z.string().max(300),
      elsewhereLabel: z.string().max(80),
      bookCallLabel: z.string().max(80),
    })
    .optional(),
});

export const updateSiteSettingsSchema = z.object({
  ownerName: z.string().min(1).max(120),
  headline: z.string().min(1).max(200),
  heroTitle: z.string().max(160).optional(),
  tagline: z.string().max(300).optional(),
  bioMd: z.string().max(10_000),
  showBio: z.boolean().optional(),
  location: z.string().max(120).optional(),
  timezone: z.string().max(80).optional(),
  availabilityStatus: z.enum(['open', 'limited', 'unavailable']).optional(),
  availabilityNote: z.string().max(200).optional(),
  emailPublic: z
    .string()
    .max(160)
    .refine((value) => value === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
      message: 'Enter a valid email address',
    })
    .optional(),
  bookingUrl: z.string().max(300).optional(),
  skills: z.array(z.string().min(1).max(60)).max(50),
  contactLinks: z.array(contactLinkSchema).max(20),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(300).optional(),
  themeAccent: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a six-digit hex colour, for example #C13822')
    .optional(),
  themeAccentHover: z
    .string()
    .regex(
      /^(transparent|#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?)$/,
      'Use "transparent" or a 6/8-digit hex colour, for example #C9351F'
    )
    .optional(),
  publicLayout: publicLayoutSchema.optional(),
  githubInstallationId: z.number().int().positive().nullable().optional(),
});

export const connectProjectSchema = z.object({
  githubRepoId: z.number().int().positive(),
  githubFullName: z.string().regex(/^[^/\s]+\/[^/\s]+$/, 'Expected owner/repo format'),
  title: z.string().min(1).max(160),
  slug: slugSchema,
  trackedBranches: z.array(z.string().min(1).max(200)).min(1).max(20),
  importContent: z.boolean().optional(),
});

export const projectSectionInputSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(['problem', 'approach', 'architecture', 'outcome', 'custom']),
  title: z.string().min(1).max(120),
  bodyMd: z.string().max(50_000),
  sortOrder: z.number().int().min(0).default(0),
});

export const projectMetricInputSchema = z.object({
  id: z.string().uuid().optional(),
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(60),
  sortOrder: z.number().int().min(0).default(0),
});

/**
 * Creates a portfolio case study without connecting a GitHub repository.
 * Manual projects have no backup source; they exist for work that cannot be
 * mirrored from GitHub (client work, private contracts, design studies).
 */
export const createProjectSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1).max(160),
  tagline: z.string().max(240).default(''),
  summary: z.string().max(500).default(''),
  contentMd: z.string().max(50_000).default(''),
  category: z.string().max(80).default(DEFAULT_PROJECT_CATEGORY),
  status: z.enum(['shipped', 'in_progress', 'paused', 'archived']).default('shipped'),
  role: z.string().max(120).default(''),
  teamSize: z.string().max(40).default(''),
  startedOn: z.string().max(40).default(''),
  endedOn: z.string().max(40).default(''),
  featured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
  techStack: z.array(z.string().min(1).max(60)).max(30).default([]),
  liveUrl: z.string().max(300).default(''),
  demoVideoUrl: z.string().max(300).default(''),
  docsUrl: z.string().max(300).default(''),
  seoTitle: z.string().max(160).default(''),
  seoDescription: z.string().max(300).default(''),
  lockedFields: z.array(z.string().min(1).max(60)).max(30).default([]),
  visibility: z.enum(['private', 'public']).default('private'),
  sections: z.array(projectSectionInputSchema).max(20).default([]),
  metrics: z.array(projectMetricInputSchema).max(20).default([]),
});

/** Creates one case-study section on an existing project. */
export const createProjectSectionSchema = z.object({
  kind: z.enum(['problem', 'approach', 'architecture', 'outcome', 'custom']),
  title: z.string().min(1).max(120),
  bodyMd: z.string().max(50_000),
  sortOrder: z.number().int().min(0).optional(),
});

export const updateProjectSectionSchema = createProjectSectionSchema.partial();

/** Creates one metric callout on an existing project. */
export const createProjectMetricSchema = z.object({
  label: z.string().min(1).max(80),
  value: z.string().min(1).max(60),
  sortOrder: z.number().int().min(0).optional(),
});

export const updateProjectMetricSchema = createProjectMetricSchema.partial();

export const updateProjectSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  tagline: z.string().max(240).optional(),
  summary: z.string().max(500).optional(),
  contentMd: z.string().max(50_000).optional(),
  category: z.string().max(80).optional(),
  status: z.enum(['shipped', 'in_progress', 'paused', 'archived']).optional(),
  role: z.string().max(120).optional(),
  teamSize: z.string().max(40).optional(),
  startedOn: z.string().max(40).optional(),
  endedOn: z.string().max(40).optional(),
  featured: z.boolean().optional(),
  homeMetricsLimit: z.number().int().min(0).max(20).optional(),
  sortOrder: z.number().int().min(0).optional(),
  techStack: z.array(z.string().min(1).max(60)).max(30).optional(),
  liveUrl: z.string().max(300).optional(),
  demoVideoUrl: z.string().max(300).optional(),
  docsUrl: z.string().max(300).optional(),
  showRepoLink: z.boolean().optional(),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(300).optional(),
  lockedFields: z.array(z.string().min(1).max(60)).optional(),
  visibility: z.enum(['private', 'public']).optional(),
  trackedBranches: z.array(z.string().min(1).max(200)).min(1).max(20).optional(),
  retentionLimit: z.number().int().min(1).max(50).optional(),
  sections: z.array(projectSectionInputSchema).max(20).optional(),
  metrics: z.array(projectMetricInputSchema).max(20).optional(),
});

export const postKindSchema = z.enum(['note', 'notice']);

export const createPostSchema = z.object({
  slug: slugSchema,
  title: z.string().min(1).max(180),
  summary: z.string().max(500).default(''),
  contentMd: z.string().max(100_000).default(''),
  tags: z.array(z.string().min(1).max(40)).max(15).default([]),
  kind: postKindSchema.default('note'),
  noticeEnabled: z.boolean().default(false),
  published: z.boolean().default(false),
});

export const updatePostSchema = createPostSchema.partial();

export const mediaFitModeSchema = z.enum(['auto', 'cover', 'contain', 'natural']);
export const mediaFrameBgSchema = z
  .string()
  .trim()
  .regex(
    /^(auto|surface|white|dark|#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6})$/,
    'Must be auto, surface, white, dark, or a hex color'
  );

export const presignMediaSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MEDIA_MIME_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_MEDIA_SIZE_BYTES),
  altText: z.string().max(300).default(''),
  caption: z.string().max(300).default(''),
  role: z.enum(['cover', 'gallery', 'architecture', 'avatar', 'resume', 'og']).default('gallery'),
  isPublicCover: z.boolean().default(false),
  width: z.number().int().min(1).max(20_000).nullable().optional(),
  height: z.number().int().min(1).max(20_000).nullable().optional(),
  fitMode: mediaFitModeSchema.default('auto'),
  frameBg: mediaFrameBgSchema.default('auto'),
});

export const confirmMediaSchema = presignMediaSchema.extend({
  assetId: z.string().uuid(),
  objectKey: z.string().min(1),
});

export const importGitHubMediaSchema = z.object({
  path: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine(
      (p) => !p.startsWith('/') && !p.includes('..') && !p.includes('\\'),
      'Invalid repository file path'
    ),
  branch: z.string().trim().min(1).max(200).optional(),
  altText: z.string().max(300).default(''),
  caption: z.string().max(300).default(''),
  role: z.enum(['cover', 'gallery', 'architecture']).default('gallery'),
  isPublicCover: z.boolean().default(false),
  fitMode: mediaFitModeSchema.default('auto'),
  frameBg: mediaFrameBgSchema.default('auto'),
});

/** Project media can only be reclassified among the three project-level roles. */
export const projectMediaRoleSchema = z.enum(['cover', 'gallery', 'architecture']);

export const updateMediaSchema = z.object({
  filename: z.string().min(1).max(255).optional(),
  altText: z.string().max(300).optional(),
  caption: z.string().max(300).optional(),
  role: projectMediaRoleSchema.optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  isPublicCover: z.boolean().optional(),
  width: z.number().int().min(1).max(20_000).nullable().optional(),
  height: z.number().int().min(1).max(20_000).nullable().optional(),
  fitMode: mediaFitModeSchema.optional(),
  frameBg: mediaFrameBgSchema.optional(),
});

export const reorderMediaSchema = z.object({
  /** Complete ordered list of asset ids for the project. */
  assetIds: z.array(z.string().uuid()).min(1).max(200),
});

export const siteMediaKindSchema = z.enum(['avatar', 'resume', 'og']);

const siteMediaBaseSchema = z.object({
  kind: siteMediaKindSchema,
  filename: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MEDIA_MIME_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_MEDIA_SIZE_BYTES),
});

function refineSiteMedia(
  value: z.infer<typeof siteMediaBaseSchema>,
  ctx: z.RefinementCtx
): void {
  const limit =
    value.kind === 'resume' ? MAX_SITE_RESUME_SIZE_BYTES : MAX_SITE_IMAGE_SIZE_BYTES;
  if (value.sizeBytes > limit) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['sizeBytes'],
      message: `The ${value.kind === 'resume' ? 'résumé' : 'image'} limit is ${Math.round(
        limit / (1024 * 1024)
      )} MB.`,
    });
  }
  if (value.kind === 'resume' && value.mimeType !== 'application/pdf') {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['mimeType'],
      message: 'A résumé must be uploaded as a PDF.',
    });
  }
  if (value.kind !== 'resume' && !value.mimeType.startsWith('image/')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['mimeType'],
      message: 'Portrait and social preview must be images.',
    });
  }
}

export const presignSiteMediaSchema = siteMediaBaseSchema.superRefine(refineSiteMedia);

export const confirmSiteMediaSchema = siteMediaBaseSchema
  .extend({ objectKey: z.string().min(1) })
  .superRefine(refineSiteMedia);

export type SiteMediaKind = z.infer<typeof siteMediaKindSchema>;

/**
 * Selects backup snapshots for manual pruning. `keepLatest` protects the newest
 * snapshots per project before the status/age filters remove the rest.
 */
export const pruneSnapshotsSchema = z.object({
  projectId: z.string().uuid().optional(),
  status: z.enum(['failed', 'completed', 'all']).default('failed'),
  keepLatest: z.number().int().min(0).max(100).default(0),
  olderThanDays: z.number().int().min(0).max(3650).optional(),
  dryRun: z.boolean().default(true),
});

export const revalidatePayloadSchema = z.object({
  slugs: z.array(slugSchema).max(100).default([]),
  paths: z
    .array(
      z
        .string()
        .min(1)
        .max(300)
        .refine((value) => value.startsWith('/') && !value.startsWith('//'), {
          message: 'Paths must start with a single "/"',
        })
    )
    .max(100)
    .default([]),
  tags: z.array(z.string().min(1).max(100).regex(/^[a-zA-Z0-9:_.-]+$/)).max(50).default([]),
});
