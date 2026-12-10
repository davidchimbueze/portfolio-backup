import fs from 'node:fs/promises';
import cron, { type ScheduledTask } from 'node-cron';
import type { Database } from '../db/index.js';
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

  const cronExpression = env.EXPORT_CRON?.trim() || '0 3 1 * *';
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
    timezone: env.EXPORT_TIMEZONE?.trim() || undefined,
  };
}

/**
 * Runs the encrypted export on a schedule inside the API container, so no
 * laptop and no local disk is involved.
 *
 * The default `0 3 1 * *` fires just after midnight on the 1st and labels the
 * folder with the previous month, closing the month that just ended.
 */
export function startExportScheduler(
  db: Database,
  storage: StorageClient,
  env = process.env
): ScheduledTask | null {
  const config = readExportConfig(env);
  if (!config) return null;

  const b2Client = createB2Client(config.b2);
  let running = false;
  let resultWorkRoot = '';

  const task = cron.schedule(
    config.cronExpression,
    async () => {
      if (running) {
        console.warn('[export] previous run still active, skipping this tick');
        return;
      }
      running = true;
      const startedAt = new Date();
      const folderDate = new Date(startedAt.getTime() - 24 * 60 * 60 * 1000);
      console.log(`[export] monthly export started at ${startedAt.toISOString()}`);
      try {
        const result = await runOffsiteExport(db, storage, config.recipient, {
          latestPerRepo: config.latestPerRepo,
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
          console.error('[export] nothing to upload');
          return;
        }

        const uploaded = await uploadExportFolder(
          b2Client,
          config.b2.bucket,
          result.folderName,
          result.outputDir
        );
        console.log(
          `[export] uploaded ${uploaded.length} file(s) to ${config.b2.bucket}/${result.folderName}`
        );

        const prune = foldersToPrune(
          await listMonthPrefixes(b2Client, config.b2.bucket),
          config.keepMonths,
          result.folderName
        );
        for (const name of prune) {
          await deletePrefix(b2Client, config.b2.bucket, `${name}/`);
        }
        if (prune.length > 0) {
          console.log(`[export] pruned old folders: ${prune.join(', ')}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[export] run failed', err);
        await sendExportFailureAlert(message);
      } finally {
        if (resultWorkRoot) {
          await fs.rm(resultWorkRoot, { recursive: true, force: true }).catch(() => undefined);
          resultWorkRoot = '';
        }
        running = false;
      }
    },
    { timezone: config.timezone }
  );

  console.log(
    `[export] scheduled "${config.cronExpression}"${config.timezone ? ` (${config.timezone})` : ''} -> b2:${config.b2.bucket}`
  );
  return task;
}
