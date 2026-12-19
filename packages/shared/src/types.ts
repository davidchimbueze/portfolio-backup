import type { PublicLayoutConfig } from './layout.js';

export type ProjectVisibility = 'private' | 'public';
export type SnapshotStatus = 'pending' | 'completed' | 'failed';
export type SyncTriggerSource = 'webhook' | 'poll' | 'manual';
export type AvailabilityStatus = 'open' | 'limited' | 'unavailable';
export type ProjectStatus = 'shipped' | 'in_progress' | 'paused' | 'archived';
export type PublishState = 'draft' | 'published';
export type ProjectSource = 'github' | 'manual';
export type SectionKind = 'problem' | 'approach' | 'architecture' | 'outcome' | 'custom';
export type MediaRole = 'cover' | 'gallery' | 'architecture' | 'avatar' | 'resume' | 'og';
export type MediaFitMode = 'auto' | 'cover' | 'contain' | 'natural';
export type MediaFrameBg = 'auto' | 'surface' | 'white' | 'dark' | (string & {});

export interface ContactLinkDTO {
  label: string;
  url: string;
}

export interface SiteSettingsDTO {
  ownerName: string;
  headline: string;
  heroTitle?: string;
  tagline: string;
  bioMd: string;
  showBio?: boolean;
  location: string;
  timezone: string;
  availabilityStatus: AvailabilityStatus;
  availabilityNote: string;
  emailPublic: string;
  bookingUrl: string;
  skills: string[];
  contactLinks: ContactLinkDTO[];
  seoTitle: string;
  seoDescription: string;
  themeAccent: string;
  themeAccentHover?: string;
  avatarUrl: string;
  resumeUrl: string;
  ogImageUrl: string;
  publicLayout?: PublicLayoutConfig;
  updatedAt: string;
}

export interface ProjectSectionDTO {
  id: string;
  kind: SectionKind;
  title: string;
  bodyMd: string;
  sortOrder: number;
}

export interface ProjectMetricDTO {
  id: string;
  label: string;
  value: string;
  sortOrder: number;
}

export interface PublicMediaDTO {
  id: string;
  filename: string;
  mimeType: string;
  altText: string;
  caption: string;
  role: MediaRole;
  url: string;
  isPublicCover: boolean;
  width?: number | null;
  height?: number | null;
  fitMode?: MediaFitMode;
  frameBg?: MediaFrameBg;
}

export interface PublicRepoFactsDTO {
  languages: Record<string, number>;
  stars: number;
  forks: number;
  license: string;
  pushedAt: string;
}

export interface PublicProjectDTO {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  contentMd: string;
  category: string;
  status: ProjectStatus;
  role: string;
  teamSize: string;
  startedOn: string;
  endedOn: string;
  featured: boolean;
  homeMetricsLimit?: number;
  sortOrder: number;
  techStack: string[];
  liveUrl: string | null;
  demoVideoUrl: string | null;
  docsUrl: string | null;
  repoUrl: string | null;
  seoTitle: string;
  seoDescription: string;
  coverMedia: PublicMediaDTO | null;
  media: PublicMediaDTO[];
  sections: ProjectSectionDTO[];
  metrics: ProjectMetricDTO[];
  repoFacts: PublicRepoFactsDTO | null;
  updatedAt: string;
}

export type PostKind = 'note' | 'notice';

export interface PublicPostDTO {
  id: string;
  slug: string;
  title: string;
  summary: string;
  contentMd: string;
  tags: string[];
  kind: PostKind;
  noticeEnabled: boolean;
  publishedAt: string;
  updatedAt: string;
}

export interface PublicActivityItemDTO {
  projectSlug: string;
  projectTitle: string;
  branchRefs: Record<string, string>;
  createdAt: string;
}

export interface PublicSiteManifestDTO {
  generatedAt: string;
  site: SiteSettingsDTO;
  projects: PublicProjectDTO[];
  posts: PublicPostDTO[];
  recentActivity: PublicActivityItemDTO[];
}

export interface MediaAssetDTO {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText: string;
  caption: string;
  role: MediaRole;
  sortOrder: number;
  privateObjectKey: string;
  publicObjectKey: string | null;
  publicUrl: string | null;
  isPublicCover: boolean;
  width: number | null;
  height: number | null;
  fitMode: MediaFitMode;
  frameBg: MediaFrameBg;
  createdAt: string;
}

export interface BackupSnapshotDTO {
  id: string;
  projectId: string;
  /** Stable sha256 of the tracked branch head set, used to skip duplicates. */
  contentHash: string | null;
  branchRefs: Record<string, string>;
  bundleObjectKey: string | null;
  sizeBytes: number | null;
  triggerSource: SyncTriggerSource;
  status: SnapshotStatus;
  errorMessage: string | null;
  createdAt: string;
}

/** Snapshot row joined with its project label for the cross-repository ledger. */
export interface AdminSnapshotRowDTO extends BackupSnapshotDTO {
  projectTitle: string;
  projectSlug: string;
}

/** Media row joined with its project label for the cross-repository library. */
export interface AdminMediaRowDTO extends MediaAssetDTO {
  projectTitle: string;
  projectSlug: string;
}

export interface RepoMetadataDTO {
  description: string;
  homepage: string;
  topics: string[];
  languages: Record<string, number>;
  stars: number;
  forks: number;
  license: string;
  isPrivate: boolean;
  repoCreatedAt: string;
  pushedAt: string;
  detectedStack: string[];
  fetchedAt: string;
}

export interface AdminProjectDTO {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  summary: string;
  contentMd: string;
  category: string;
  status: ProjectStatus;
  role: string;
  teamSize: string;
  startedOn: string;
  endedOn: string;
  featured: boolean;
  homeMetricsLimit?: number;
  sortOrder: number;
  techStack: string[];
  liveUrl: string;
  demoVideoUrl: string;
  docsUrl: string;
  showRepoLink: boolean;
  seoTitle: string;
  seoDescription: string;
  publishState: PublishState;
  lockedFields: string[];
  visibility: ProjectVisibility;
  /** Null for manual (non-GitHub) case studies. */
  githubRepoId: number | null;
  githubFullName: string;
  /** How the project entered the portfolio: a GitHub connection or manual authoring. */
  source: ProjectSource;
  trackedBranches: string[];
  retentionLimit: number;
  latestSnapshot: BackupSnapshotDTO | null;
  /** True when at least one uploaded asset is a cover (public or not yet live). */
  hasCover: boolean;
  /** Total stored backups for this project, for console totals. */
  snapshotCount: number;
  /** Number of authored case-study sections, so completeness reflects real content. */
  sectionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProjectDetailDTO {
  project: AdminProjectDTO;
  snapshots: BackupSnapshotDTO[];
  mediaAssets: MediaAssetDTO[];
  sections: ProjectSectionDTO[];
  metrics: ProjectMetricDTO[];
  repoMetadata: RepoMetadataDTO | null;
}

export interface AdminPostDTO {
  id: string;
  slug: string;
  title: string;
  summary: string;
  contentMd: string;
  tags: string[];
  kind: PostKind;
  noticeEnabled: boolean;
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GitHubRepoDTO {
  id: number;
  fullName: string;
  name: string;
  private: boolean;
  defaultBranch: string;
  sizeKb: number;
}

export interface GitHubImageEntryDTO {
  path: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface GitHubContentEntryDTO {
  path: string;
  name: string;
  type: 'dir' | 'file';
  sizeBytes: number;
  mimeType: string | null;
}
