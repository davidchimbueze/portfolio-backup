import type { NextConfig } from 'next';

function mediaOrigin(): string | undefined {
  if (process.env.PUBLIC_MEDIA_BASE_URL) return process.env.PUBLIC_MEDIA_BASE_URL;
  // The manifest lives in the same public bucket, so its origin is a safe
  // fallback when only NEXT_PUBLIC_MANIFEST_URL is configured.
  const manifestUrl = process.env.NEXT_PUBLIC_MANIFEST_URL;
  if (!manifestUrl) return undefined;
  try {
    return new URL(manifestUrl).origin;
  } catch {
    return undefined;
  }
}

const publicMediaBase = mediaOrigin();
const remotePatterns: NonNullable<NextConfig['images']>['remotePatterns'] = [];

if (publicMediaBase) {
  try {
    const parsed = new URL(publicMediaBase);
    remotePatterns.push({
      protocol: parsed.protocol.replace(':', '') as 'http' | 'https',
      hostname: parsed.hostname,
      port: parsed.port || undefined,
    });
  } catch {
    // Ignore invalid URL during static checks without env
  }
}

const nextConfig: NextConfig = {
  transpilePackages: ['@portfolio/shared'],
  images: {
    remotePatterns,
  },
  webpack: (config) => {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
    };
    return config;
  },
};

export default nextConfig;
