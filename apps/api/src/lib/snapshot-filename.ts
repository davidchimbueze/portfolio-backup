/**
 * Readable, portable names for downloaded bundles.
 *
 * Object keys stay unique because each snapshot has its own prefix. The file
 * name is what the owner sees in the download dialog and on disk, so it leads
 * with the repository name instead of an opaque UUID.
 */

/** `owner/repo` -> `owner-repo`; strips characters that are awkward on disk. */
export function repoFileSlug(fullName: string): string {
  const slug = fullName
    .trim()
    .replace(/[^a-zA-Z0-9._/-]+/g, '-')
    .replace(/[/]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'repository';
}

function stamp(date: Date): string {
  const iso = date.toISOString(); // 2026-12-09T03:45:12.000Z
  return `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 16).replace(':', '')}`;
}

/** `owner-repo-20261209-0345.bundle` */
export function bundleFilename(fullName: string, createdAt: Date): string {
  return `${repoFileSlug(fullName)}-${stamp(createdAt)}.bundle`;
}
