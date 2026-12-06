import { createHash } from 'node:crypto';

/**
 * Canonical identity for a backup: the sorted set of tracked `branch:sha`
 * pairs. Two syncs that see the same heads produce the same hash, so the
 * worker can skip creating and uploading a duplicate bundle.
 */
export function computeContentHash(branchRefs: Record<string, string>): string {
  const canonical = Object.keys(branchRefs)
    .sort()
    .map((branch) => `${branch}:${branchRefs[branch]}`)
    .join('\n');
  return createHash('sha256').update(canonical).digest('hex');
}

/** Narrows a repo-wide branch listing down to the branches this project tracks. */
export function trackedBranchRefs(
  heads: Record<string, string>,
  trackedBranches: readonly string[]
): Record<string, string> {
  const refs: Record<string, string> = {};
  for (const branch of trackedBranches) {
    const sha = heads[branch];
    if (sha) refs[branch] = sha;
  }
  return refs;
}
