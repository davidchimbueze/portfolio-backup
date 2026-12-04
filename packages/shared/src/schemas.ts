import { z } from 'zod';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'video/mp4',
  'application/pdf',
] as const;

export const MAX_MEDIA_SIZE_BYTES = 52_428_800; // 50 MB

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

export const updateSiteSettingsSchema = z.object({
  ownerName: z.string().min(1).max(120),
  headline: z.string().min(1).max(200),
  bioMd: z.string().max(10_000),
  skills: z.array(z.string().min(1).max(60)).max(50),
  contactLinks: z.array(contactLinkSchema).max(20),
  githubInstallationId: z.number().int().positive().nullable().optional(),
});

export const connectProjectSchema = z.object({
  githubRepoId: z.number().int().positive(),
  githubFullName: z.string().regex(/^[^/\s]+\/[^/\s]+$/, 'Expected owner/repo format'),
  title: z.string().min(1).max(160),
  slug: slugSchema,
  trackedBranches: z.array(z.string().min(1).max(200)).min(1).max(20),
});

export const updateProjectSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  summary: z.string().max(500).optional(),
  contentMd: z.string().max(50_000).optional(),
  techStack: z.array(z.string().min(1).max(60)).max(30).optional(),
  visibility: z.enum(['private', 'public']).optional(),
  trackedBranches: z.array(z.string().min(1).max(200)).min(1).max(20).optional(),
  retentionLimit: z.number().int().min(1).max(50).optional(),
});

export const presignMediaSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MEDIA_MIME_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_MEDIA_SIZE_BYTES),
  altText: z.string().max(300).default(''),
  isPublicCover: z.boolean().default(false),
});

export const confirmMediaSchema = presignMediaSchema.extend({
  assetId: z.string().uuid(),
  objectKey: z.string().min(1),
});

export const revalidatePayloadSchema = z.object({
  slugs: z.array(z.string().min(1)).default([]),
});
