import { describe, expect, it } from 'vitest';
import { resolvePublicLayout, type AdminProjectDTO } from '@portfolio/shared';
import { normalizePost, normalizeProject } from '@/lib/api';
import { projectCompleteness } from '@/lib/completeness';

function baseAdminProject(overrides: Partial<AdminProjectDTO> = {}): AdminProjectDTO {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    slug: 'demo-project',
    title: 'Demo Project',
    tagline: 'Short tagline',
    summary: 'Project summary',
    contentMd: '',
    category: 'AI Tooling',
    status: 'shipped',
    role: 'Lead Engineer',
    teamSize: '1',
    startedOn: '2026-01',
    endedOn: '2026-02',
    featured: false,
    homeMetricsLimit: 3,
    sortOrder: 0,
    techStack: ['TypeScript'],
    liveUrl: '',
    demoVideoUrl: '',
    docsUrl: '',
    showRepoLink: true,
    seoTitle: '',
    seoDescription: '',
    publishState: 'draft',
    lockedFields: [],
    visibility: 'private',
    githubRepoId: 123,
    githubFullName: 'owner/demo-project',
    source: 'github',
    trackedBranches: ['main'],
    retentionLimit: 5,
    latestSnapshot: null,
    hasCover: false,
    snapshotCount: 0,
    sectionCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('web api normalizers', () => {
  it('fills defaults for normalizeProject including homeMetricsLimit', () => {
    const project = normalizeProject({
      id: 'p1',
      slug: 'alpha',
      title: 'Alpha',
    });
    expect(project.homeMetricsLimit).toBe(3);
    expect(project.techStack).toEqual([]);
    expect(project.metrics).toEqual([]);
    expect(project.sections).toEqual([]);
  });

  it('preserves explicit homeMetricsLimit=0 (all metrics)', () => {
    const project = normalizeProject({
      id: 'p1',
      slug: 'alpha',
      title: 'Alpha',
      homeMetricsLimit: 0,
    });
    expect(project.homeMetricsLimit).toBe(0);
  });

  it('fills defaults for normalizePost', () => {
    const post = normalizePost({ id: 'post-1', slug: 'hello', title: 'Hello' });
    expect(post.kind).toBe('note');
    expect(post.noticeEnabled).toBe(false);
    expect(post.tags).toEqual([]);
  });
});

describe('projectCompleteness', () => {
  it('scores 100% when all 5 checklist items are present', () => {
    const result = projectCompleteness(
      baseAdminProject({
        hasCover: true,
        sectionCount: 3,
      })
    );
    expect(result.score).toBe(100);
    expect(result.checks.filter((c) => !c.done)).toEqual([]);
  });

  it('reports missing items accurately', () => {
    const result = projectCompleteness(
      baseAdminProject({
        summary: '',
        tagline: '',
        techStack: [],
        hasCover: false,
        sectionCount: 0,
      })
    );
    expect(result.score).toBe(20);
    expect(result.checks.filter((c) => !c.done).map((c) => c.label)).toEqual([
      'Summary',
      'Case study sections',
      'Stack',
      'Cover image',
    ]);
  });
});

describe('resolvePublicLayout', () => {
  it('returns all 6 default sections and footer/writingPage defaults', () => {
    const layout = resolvePublicLayout(null);
    expect(layout.sections.map((s) => s.id)).toEqual([
      'hero',
      'about',
      'work',
      'index',
      'writing',
      'contact',
    ]);
    expect(layout.footer.showAdminLink).toBe(true);
    expect(layout.footer.adminLinkLabel).toBe('Console');
    expect(layout.writingPage?.heading).toBe('Notes, in public.');
  });
});
