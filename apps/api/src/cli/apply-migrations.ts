/**
 * Applies every SQL file in `src/db/migrations` in order, tracking what ran.
 *
 * The repo has no generated Drizzle `meta/_journal.json`, so `drizzle-kit
 * migrate` cannot run. This runner records applied files in
 * `_schema_migrations` and bootstraps that table from the shape of an existing
 * database, which makes it safe to run against both fresh and already-migrated
 * databases.
 *
 * Run: npm run db:migrate --workspace=apps/api
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function findEnvFile(start: string): string | null {
  let dir = start;
  for (;;) {
    const candidate = path.join(dir, '.env');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function loadEnvFile(): void {
  const envFile = findEnvFile(process.cwd());
  if (!envFile) return;
  for (const rawLine of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = rawLine.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    const key = match[1]!;
    let value = (match[2] ?? '').trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

const { sqlClient } = await import('../db/index.js');

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(here, '../db/migrations');

await sqlClient.unsafe(`
  CREATE TABLE IF NOT EXISTS "_schema_migrations" (
    "filename" text PRIMARY KEY,
    "applied_at" timestamptz NOT NULL DEFAULT now()
  );
`);

/**
 * Existing databases were migrated before this runner existed. Detect their
 * shape once and record the files they already contain, rather than replaying
 * statements like `CREATE TYPE`, which are not idempotent.
 */
const legacyMarkers: Record<string, string> = {
  '0001_init.sql': `SELECT to_regclass('public.owner_auth') IS NOT NULL AS present`,
  '0002_v2_foundations.sql': `SELECT to_regclass('public.project_sections') IS NOT NULL AS present`,
  '0003_site_identity.sql': `SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'site_settings' AND column_name = 'avatar_object_key'
  ) AS present`,
};

const files = fs
  .readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .sort((a, b) => a.localeCompare(b));

const recordedRows = await sqlClient.unsafe<Array<{ filename: string }>>(
  `SELECT filename FROM "_schema_migrations"`
);
const recorded = new Set(recordedRows.map((row) => row.filename));

for (const [filename, probe] of Object.entries(legacyMarkers)) {
  if (recorded.has(filename) || !files.includes(filename)) continue;
  const rows = await sqlClient.unsafe<Array<{ present: boolean }>>(probe);
  if (rows[0]?.present) {
    await sqlClient.unsafe(
      `INSERT INTO "_schema_migrations" ("filename") VALUES ($1) ON CONFLICT DO NOTHING`,
      [filename]
    );
    recorded.add(filename);
    console.log(`recorded existing ${filename}`);
  }
}

let applied = 0;
for (const file of files) {
  if (recorded.has(file)) {
    console.log(`skip ${file} (already applied)`);
    continue;
  }
  const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
  await sqlClient.unsafe(sql);
  await sqlClient.unsafe(`INSERT INTO "_schema_migrations" ("filename") VALUES ($1)`, [file]);
  applied += 1;
  console.log(`applied ${file}`);
}

console.log(`\n${applied} new migration file(s) applied, ${files.length - applied} already up to date.`);

await sqlClient.end();
