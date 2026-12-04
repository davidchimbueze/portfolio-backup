import { describe, expect, it } from 'vitest';
import {
  cleanReadmeMarkdown,
  detectStackFromManifests,
  formatRepoTitle,
} from '../src/lib/importer.js';

describe('smart importer helpers', () => {
  it('formats repository names into title case', () => {
    expect(formatRepoTitle('octocat/personal-portfolio-v2')).toBe('Personal Portfolio V2');
    expect(formatRepoTitle('octocat/ai_agent_sdk')).toBe('Ai Agent Sdk');
  });

  it('detects tech stack from package.json and Dockerfile', () => {
    const stack = detectStackFromManifests(
      {
        'package.json': JSON.stringify({
          dependencies: { next: '15.0.0', react: '19.0.0', fastify: '5.0.0' },
          devDependencies: { vitest: '2.0.0' },
        }),
        Dockerfile: 'FROM node:22',
      },
      { TypeScript: 50000, CSS: 3000 }
    );
    expect(stack).toContain('TypeScript');
    expect(stack).toContain('Next.js');
    expect(stack).toContain('Fastify');
    expect(stack).toContain('Docker');
  });

  it('strips shields.io badges and extracts real README image URLs', () => {
    const md = [
      '# My Project',
      '![CI](https://img.shields.io/badge/ci-passing-green)',
      '[![Build](https://img.shields.io/github/actions/workflow/status/a/b/ci.yml)](https://github.com/a/b)',
      'A real system.',
      '![Architecture](./docs/arch.png)',
    ].join('\n');

    const { cleanedMd, imageUrls } = cleanReadmeMarkdown(md);
    expect(cleanedMd).not.toContain('img.shields.io');
    expect(cleanedMd).toContain('A real system.');
    expect(imageUrls).toEqual(['./docs/arch.png']);
  });
});
