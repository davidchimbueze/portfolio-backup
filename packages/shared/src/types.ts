export type ProjectVisibility = 'private' | 'public';

export type SnapshotStatus = 'pending' | 'completed' | 'failed';

export type SyncTriggerSource = 'webhook' | 'poll' | 'manual';

export interface ContactLinkDTO {
  label: string;
  url: string;
}

export interface SiteSettingsDTO {
  ownerName: string;
  headline: string;
  bioMd: string;
  skills: string[];
  contactLinks: ContactLinkDTO[];
  updatedAt: string;
}

export interface PublicMediaDTO {
  id: string;
  filename: string;
  mimeType: string;
  altText: string;
  url: string;
  isPublicCover: boolean;
}

export interface PublicProjectDTO {
  id: string;
  slug: string;
  title: string;
  summary: string;
  contentMd: string;
  techStack: string[];
  repoUrl: string | null;
  coverMedia: PublicMediaDTO | null;
  media: PublicMediaDTO[];
  updatedAt: string;
}

export interface PublicSiteManifestDTO {
  generatedAt: string;
  site: SiteSettingsDTO;
  projects: PublicProjectDTO[];
}

export interface MediaAssetDTO {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText: string;
  privateObjectKey: string;
  publicObjectKey: string | null;
  publicUrl: string | null;
  isPublicCover: boolean;
  createdAt: string;
}

export interface BackupSnapshotDTO {
  id: string;
  projectId: string;
  branchRefs: Record<string, string>;
  bundleObjectKey: string | null;
  sizeBytes: number | null;
  triggerSource: SyncTriggerSource;
  status: SnapshotStatus;
  errorMessage: string | null;
  createdAt: string;
}

export interface AdminProjectDTO {
  id: string;
  slug: string;
  title: string;
  summary: string;
  contentMd: string;
  techStack: string[];
  visibility: ProjectVisibility;
  githubRepoId: number;
  githubFullName: string;
  trackedBranches: string[];
  retentionLimit: number;
  latestSnapshot: BackupSnapshotDTO | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProjectDetailDTO {
  project: AdminProjectDTO;
  snapshots: BackupSnapshotDTO[];
  mediaAssets: MediaAssetDTO[];
}

export interface GitHubRepoDTO {
  id: number;
  fullName: string;
  name: string;
  private: boolean;
  defaultBranch: string;
  sizeKb: number;
}
