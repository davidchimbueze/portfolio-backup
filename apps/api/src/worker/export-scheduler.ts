import fs from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import cron, { type ScheduledTask } from 'node-cron';
import type { Database } from '../db/index.js';
import { siteSettings } from '../db/schema.js';
import { sendExportFailureAlert } from '../lib/alerts.js';
import {
  createB2Client,
  deletePrefix,
  listMonthPrefixes,
  missingB2Keys,
  readB2Config,
  uploadExportFolder,
  type B2Config,
} from '../lib/b2.js';
import { foldersToPrune, runOffsiteExport } from '../lib/offsite-export.js';
import type { StorageClient } from '../lib/s3.js';

export interface ExportScheduleConfig {
  recipient: string;
  b2: B2Config;
  cronExpression: string;
  keepMonths: number;
  latestPerRepo: number;
  timezone?: string;
}

export interface OffsiteCredentialsStatus {
  configured: boolean;
  scheduledEnabled: boolean;
  missingKeys: string[];
  recipient?: string;
  b2?: B2Config;
  keepMonths: number;
  latestPerRepo: number;
  timezone?: string;
}

export interface OffsiteExportRunResult {
  ok: boolean;
  folderName: string;
  exportedCount: number;
  uploadedCount: number;
  prunedFolders: string[];
  failures: Array<{ projectId: string; snapshotId: string; error: string }>;
}

let activeTask: ScheduledTask | null = null;
let exportRunning = false;

export function isExportRunning(): boolean {
  return exportRunning;
}

/** Reads offsite B2 + age credentials regardless of whether scheduled cron is enabled. */
export function readOffsiteCredentials(env = process.env): OffsiteCredentialsStatus {
  const missingKeys: string[] = [];
  const recipient = env.AGE_RECIPIENT?.trim();
  if (!recipient) missingKeys.push('AGE_RECIPIENT');

  const b2 = readB2Config(env);
  if (!b2) {
    missingKeys.push(...missingB2Keys(env));
  }

  const keepMonths = Number(env.EXPORT_KEEP_MONTHS ?? '6');
  const latestPerRepo = Number(env.EXPORT_LATEST ?? '1');

  return {
    configured: Boolean(recipient && b2),
    scheduledEnabled: env.EXPORT_ENABLED === 'true',
    missingKeys,
    recipient: recipient || undefined,
    b2: b2 ?? undefined,
    keepMonths: Number.isFinite(keepMonths) && keepMonths >= 1 ? keepMonths : 6,
    latestPerRepo: Number.isFinite(latestPerRepo) && latestPerRepo >= 1 ? latestPerRepo : 1,
    timezone: env.EXPORT_TIMEZONE?.trim() || 'Africa/Lagos',
  };
}

/** Reads export settings from the environment; returns null when disabled. */
export function readExportConfig(env = process.env): ExportScheduleConfig | null {
  if (env.EXPORT_ENABLED !== 'true') return null;

  const recipient = env.AGE_RECIPIENT?.trim();
  if (!recipient) {
    console.error('[export] EXPORT_ENABLED is true but AGE_RECIPIENT is missing');
    return null;
  }

  const b2 = readB2Config(env);
  if (!b2) {
    console.error(`[export] EXPORT_ENABLED is true but B2 is not configured: ${missingB2Keys(env).join(', ')}`);
    return null;
  }

  const cronExpression = env.EXPORT_CRON?.trim() || '0 0 1 * *';
  if (!cron.validate(cronExpression)) {
    console.error(`[export] invalid EXPORT_CRON "${cronExpression}"`);
    return null;
  }

  const keepMonths = Number(env.EXPORT_KEEP_MONTHS ?? '6');
  const latestPerRepo = Number(env.EXPORT_LATEST ?? '1');

  return {
    recipient,
    b2,
    cronExpression,
    keepMonths: Number.isFinite(keepMonths) && keepMonths >= 1 ? keepMonths : 6,
    latestPerRepo: Number.isFinite(latestPerRepo) && latestPerRepo >= 1 ? latestPerRepo : 1,
    timezone: env.EXPORT_TIMEZONE?.trim() || 'Africa/Lagos',
  };
}

/**
 * Executes one encrypted offsite export to Backblaze B2 and records the
 * outcome in `site_settings`.
 */
export async function executeOffsiteExport(
  db: Database,
  storage: StorageClient,
  env = process.env,
  options: { manual?: boolean } = {}
): Promise<OffsiteExportRunResult> {
  const creds = readOffsiteCredentials(env);
  if (!creds.configured || !creds.recipient || !creds.b2) {
    throw new Error(`Offsite export is not configured: missing ${creds.missingKeys.join(', ')}`);
  }
  if (exportRunning) {
    throw new Error('An offsite export is already running');
  }

  exportRunning = true;
  const b2Client = createB2Client(creds.b2);
  const startedAt = new Date();
  // Scheduled monthly runs on the 1st label the previous month; manual runs use today's date.
  const folderDate = options.manual
    ? startedAt
    : new Date(startedAt.getTime() - 24 * 60 * 60 * 1000);
  let resultWorkRoot = '';

  console.log(
    `[export] ${options.manual ? 'manual' : 'scheduled'} export started at ${startedAt.toISOString()}`
  );

  try {
    const result = await runOffsiteExport(db, storage, creds.recipient, {
      latestPerRepo: creds.latestPerRepo,
      now: startedAt,
      folderDate,
    });
    resultWorkRoot = result.workRoot;

    if (!result.ok) {
      console.error('[export] some snapshots failed verification and were left out');
      for (const failure of result.failures) {
        console.error(`[export] ${failure.projectId}/${failure.snapshotId}: ${failure.error}`);
      }
      await sendExportFailureAlert(
        result.failures
          .map((failure) => `${failure.projectId}/${failure.snapshotId}: ${failure.error}`)
          .join('\n')
      );
    }

    if (result.exported.length === 0) {
      const msg =
        result.failures.length > 0
          ? `${result.failures.length} snapshot(s) failed: ${result.failures[0]!.error}`
          : 'No completed snapshots available to export.';
      await db
        .update(siteSettings)
        .set({
          lastExportAt: startedAt,
          lastExportStatus: result.failures.length > 0 ? 'failed' : 'empty',
          lastExportFolder: '',
          lastExportError: msg,
        })
        .where(eq(siteSettings.id, 1))
        .catch(() => undefined);
      return {
        ok: false,
        folderName: result.folderName,
        exportedCount: 0,
        uploadedCount: 0,
        prunedFolders: [],
        failures: result.failures,
      };
    }

    const uploaded = await uploadExportFolder(
      b2Client,
      creds.b2.bucket,
      result.folderName,
      result.outputDir
    );
    console.log(
      `[export] uploaded ${uploaded.length} file(s) to ${creds.b2.bucket}/${result.folderName}`
    );

    const prune = foldersToPrune(
      await listMonthPrefixes(b2Client, creds.b2.bucket),
      creds.keepMonths,
      result.folderName
    );
    for (const name of prune) {
      await deletePrefix(b2Client, creds.b2.bucket, `${name}/`);
    }
    if (prune.length > 0) {
      console.log(`[export] pruned old folders: ${prune.join(', ')}`);
    }

    await db
      .update(siteSettings)
      .set({
        lastExportAt: startedAt,
        lastExportStatus: result.ok ? 'completed' : 'partial',
        lastExportFolder: result.folderName,
        lastExportError: result.ok ? '' : `${result.failures.length} snapshot(s) failed verification`,
      })
      .where(eq(siteSettings.id, 1))
      .catch(() => undefined);

    return {
      ok: result.ok,
      folderName: result.folderName,
      exportedCount: result.exported.length,
      uploadedCount: uploaded.length,
      prunedFolders: prune,
      failures: result.failures,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[export] run failed', err);
    await sendExportFailureAlert(message);
    await db
      .update(siteSettings)
      .set({
        lastExportAt: startedAt,
        lastExportStatus: 'failed',
        lastExportError: message,
      })
      .where(eq(siteSettings.id, 1))
      .catch(() => undefined);
    throw err;
  } finally {
    if (resultWorkRoot) {
      await fs.rm(resultWorkRoot, { recursive: true, force: true }).catch(() => undefined);
      resultWorkRoot = '';
    }
    exportRunning = false;
  }
}

export function buildCronForDayOfMonth(dayOfMonth: number): string {
  const clamped = Math.min(28, Math.max(1, Math.trunc(dayOfMonth)));
  return `0 0 ${clamped} * *`;
}

/**
 * Stops any active export cron task and schedules a new one for `dayOfMonth`
 * (when `EXPORT_ENABLED === 'true'` and B2/age credentials are configured).
 */
export function rescheduleExportScheduler(
  db: Database,
  storage: StorageClient,
  dayOfMonth: number,
  env = process.env
): ScheduledTask | null {
  if (activeTask) {
    activeTask.stop();
    activeTask = null;
  }

  const baseConfig = readExportConfig(env);
  if (!baseConfig) return null;

  const cronExpression = buildCronForDayOfMonth(dayOfMonth);
  const task = cron.schedule(
    cronExpression,
    () => {
      if (exportRunning) {
        console.warn('[export] previous run still active, skipping this tick');
        return;
      }
      void executeOffsiteExport(db, storage, env, { manual: false }).catch(() => undefined);
    },
    { timezone: baseConfig.timezone }
  );

  activeTask = task;
  console.log(
    `[export] scheduled "${cronExpression}"${baseConfig.timezone ? ` (${baseConfig.timezone})` : ''} -> b2:${baseConfig.b2.bucket}`
  );
  return task;
}

/**
 * Reads `export_day_of_month` from `site_settings` on startup so user-chosen
 * dates persist across API restarts.
 */
export async function syncExportScheduleFromDb(
  db: Database,
  storage: StorageClient,
  env = process.env
): Promise<void> {
  const [settings] = await db
    .select({ exportDayOfMonth: siteSettings.exportDayOfMonth })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1))
    .catch(() => []);
  if (settings?.exportDayOfMonth) {
    rescheduleExportScheduler(db, storage, settings.exportDayOfMonth, env);
  }
}

/**
 * Runs the encrypted export on a schedule inside the API container, so no
 * laptop and no local disk is involved.
 */
export function startExportScheduler(
  db: Database,
  storage: StorageClient,
  env = process.env
): ScheduledTask | null {
  const config = readExportConfig(env);
  if (!config) return null;

  if (activeTask) {
    activeTask.stop();
    activeTask = null;
  }

  const task = cron.schedule(
    config.cronExpression,
    () => {
      if (exportRunning) {
        console.warn('[export] previous run still active, skipping this tick');
        return;
      }
      void executeOffsiteExport(db, storage, env, { manual: false }).catch(() => undefined);
    },
    { timezone: config.timezone }
  );

  activeTask = task;
  console.log(
    `[export] scheduled "${config.cronExpression}"${config.timezone ? ` (${config.timezone})` : ''} -> b2:${config.b2.bucket}`
  );
  return task;
}
