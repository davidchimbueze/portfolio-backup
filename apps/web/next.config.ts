import type { NextConfig } from 'next';

const publicMediaBase = process.env.PUBLIC_MEDIA_BASE_URL;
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
