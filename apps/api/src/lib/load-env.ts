import fs from 'node:fs';
import path from 'node:path';

/**
 * Finds the nearest `.env` file walking up from `start`.
 * Works for `apps/api` run from its own directory (npm workspace) or the repo root.
 */
export function findEnvFile(start = process.cwd()): string | null {
  let dir = path.resolve(start);
  for (;;) {
    const candidate = path.join(dir, '.env');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Loads the nearest `.env` without overriding variables already present in the
 * process environment. Safe to call more than once.
 */
export function loadEnvFile(): void {
  const envFile = findEnvFile();
  if (!envFile) return;
  for (const rawLine of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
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
}
