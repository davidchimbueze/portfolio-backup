import { ImageResponse } from 'next/og';
import { fetchPublicManifest } from '@/lib/api';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const manifest = await fetchPublicManifest();
  const project = manifest.projects.find((p) => p.slug === slug);

  const title = project?.title ?? manifest.site.ownerName;
  const tagline = project?.tagline || project?.summary || manifest.site.headline;
  const stack = (project?.techStack ?? []).slice(0, 5).join('  ·  ');

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#090b0e',
          color: '#f3f4f6',
          padding: '64px',
          border: '2px solid #232834',
        }}
      >
        <div style={{ fontSize: 22, color: '#10b981', fontFamily: 'monospace' }}>
          ~/projects/{slug}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: 56, fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
          <div style={{ fontSize: 26, color: '#9ca3af' }}>{tagline}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 20, color: '#9ca3af' }}>
          <span>{stack}</span>
          <span style={{ color: '#10b981' }}>{manifest.site.ownerName}</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
