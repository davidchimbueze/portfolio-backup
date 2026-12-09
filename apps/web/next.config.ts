import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Loads the repo-root `.env` when the web app is run from `apps/web`.
 *
 * Next.js only reads `.env` files inside the app directory, and this repo keeps
 * one file at the root (shared with the API). Variables already present in the
 * real environment always win, so CI and production are unaffected.
 */
function loadRootEnv(): void {
  let dir = process.cwd();
  for (;;) {
    const candidate = path.join(dir, '.env');
    if (fs.existsSync(candidate)) {
      for (const rawLine of fs.readFileSync(candidate, 'utf8').split(/\r?\n/)) {
        const match = rawLine.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
        if (!match) continue;
        const key = match[1]!;
        let value = (match[2] ?? '').trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        if (process.env[key] === undefined) process.env[key] = value;
      }
      return;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

loadRootEnv();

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
