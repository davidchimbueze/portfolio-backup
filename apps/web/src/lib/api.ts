import type { PublicSiteManifestDTO } from '@portfolio/shared';

const EMPTY_MANIFEST: PublicSiteManifestDTO = {
  generatedAt: new Date(0).toISOString(),
  site: {
    ownerName: 'Portfolio Owner',
    headline: 'Software Engineer',
    tagline: '',
    bioMd: '',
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
    themeAccent: '#10b981',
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
      next: { revalidate: 300 },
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
      projects: Array.isArray(raw.projects) ? raw.projects : [],
      posts: Array.isArray(raw.posts) ? raw.posts : [],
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
