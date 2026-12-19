import type { PublicPostDTO, PublicProjectDTO, PublicSiteManifestDTO } from '@portfolio/shared';

export function normalizeProject(raw: Partial<PublicProjectDTO>): PublicProjectDTO {
  return {
    id: raw.id ?? '',
    slug: raw.slug ?? '',
    title: raw.title ?? 'Untitled Project',
    tagline: raw.tagline ?? '',
    summary: raw.summary ?? '',
    contentMd: raw.contentMd ?? '',
    category: raw.category ?? '',
    status: raw.status ?? 'shipped',
    role: raw.role ?? '',
    teamSize: raw.teamSize ?? '',
    startedOn: raw.startedOn ?? '',
    endedOn: raw.endedOn ?? '',
    featured: Boolean(raw.featured),
    homeMetricsLimit:
      typeof raw.homeMetricsLimit === 'number' ? raw.homeMetricsLimit : 3,
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
    techStack: Array.isArray(raw.techStack) ? raw.techStack : [],
    liveUrl: raw.liveUrl ?? null,
    demoVideoUrl: raw.demoVideoUrl ?? null,
    docsUrl: raw.docsUrl ?? null,
    repoUrl: raw.repoUrl ?? null,
    seoTitle: raw.seoTitle ?? '',
    seoDescription: raw.seoDescription ?? '',
    coverMedia: raw.coverMedia ?? null,
    media: Array.isArray(raw.media) ? raw.media : [],
    sections: Array.isArray(raw.sections) ? raw.sections : [],
    metrics: Array.isArray(raw.metrics) ? raw.metrics : [],
    repoFacts: raw.repoFacts ?? null,
    updatedAt: raw.updatedAt ?? new Date(0).toISOString(),
  };
}

export function normalizePost(raw: Partial<PublicPostDTO>): PublicPostDTO {
  return {
    id: raw.id ?? '',
    slug: raw.slug ?? '',
    title: raw.title ?? 'Untitled Post',
    summary: raw.summary ?? '',
    contentMd: raw.contentMd ?? '',
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    kind: raw.kind === 'notice' ? 'notice' : 'note',
    noticeEnabled: Boolean(raw.noticeEnabled),
    publishedAt: raw.publishedAt ?? new Date(0).toISOString(),
    updatedAt: raw.updatedAt ?? new Date(0).toISOString(),
  };
}

const EMPTY_MANIFEST: PublicSiteManifestDTO = {
  generatedAt: new Date(0).toISOString(),
  site: {
    ownerName: 'Portfolio Owner',
    headline: 'Software Engineer',
    heroTitle: 'Intelligence, built for the real world.',
    tagline: '',
    bioMd: '',
    showBio: true,
    location: '',
    timezone: '',
    availabilityStatus: 'open',
    availabilityNote: '',
    emailPublic: '',
    bookingUrl: '',
    skills: [],
    contactLinks: [],
    seoTitle: '',
    seoDescription: '',
    themeAccent: '#C13822',
    avatarUrl: '',
    resumeUrl: '',
    ogImageUrl: '',
    updatedAt: new Date(0).toISOString(),
  },
  projects: [],
  posts: [],
  recentActivity: [],
};

/** Fetches the CDN-cached public manifest without touching apps/api. */
export async function fetchPublicManifest(): Promise<PublicSiteManifestDTO> {
  const manifestUrl = process.env.NEXT_PUBLIC_MANIFEST_URL;
  if (!manifestUrl) {
    return EMPTY_MANIFEST;
  }
  try {
    const res = await fetch(manifestUrl, {
      next: { revalidate: 300, tags: ['public-manifest'] },
    });
    if (!res.ok) {
      return EMPTY_MANIFEST;
    }
    const raw = (await res.json()) as Partial<PublicSiteManifestDTO> | null;
    if (!raw || typeof raw !== 'object') {
      return EMPTY_MANIFEST;
    }
    return {
      generatedAt: raw.generatedAt ?? EMPTY_MANIFEST.generatedAt,
      site: {
        ...EMPTY_MANIFEST.site,
        ...(raw.site ?? {}),
        skills: raw.site?.skills ?? [],
        contactLinks: raw.site?.contactLinks ?? [],
      },
      projects: Array.isArray(raw.projects) ? raw.projects.map(normalizeProject) : [],
      posts: Array.isArray(raw.posts) ? raw.posts.map(normalizePost) : [],
      recentActivity: Array.isArray(raw.recentActivity) ? raw.recentActivity : [],
    };
  } catch {
    return EMPTY_MANIFEST;
  }
}

/** Browser-side same-origin fetch helper through the Next.js BFF proxy. */
export async function apiProxyFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  const res = await fetch(`/api/proxy/${cleanPath}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(typeof body.error === 'string' ? body.error : `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}
