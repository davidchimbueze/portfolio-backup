import type { AdminProjectDTO } from '@portfolio/shared';

/**
 * Five editable facts, 20 points each. Title always exists, so the floor is 20%.
 * This is a progress indicator for the owner, not a public claim.
 */
export function projectCompleteness(project: AdminProjectDTO): { score: number; checks: Array<{ label: string; done: boolean }> } {
  const checks = [
    { label: 'Title', done: Boolean(project.title) },
    { label: 'Summary', done: Boolean(project.tagline || project.summary) },
    { label: 'Case study sections', done: project.sectionCount > 0 || project.contentMd.trim().length > 50 },
    { label: 'Stack', done: project.techStack.length > 0 },
    { label: 'Cover image', done: Boolean(project.hasCover) },
  ];
  const score = checks.filter((c) => c.done).length * 20;
  return { score, checks };
}
