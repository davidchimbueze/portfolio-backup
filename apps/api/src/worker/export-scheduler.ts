import fs from 'node:fs/promises';
import cron, { type ScheduledTask } from 'node-cron';
import type { Database } from '../db/index.js';
import { sendExportFailureAlert } from '../lib/alerts.js';
import { runDriveExport, uploadExport } from '../lib/drive-export.js';
import type { StorageClient } from '../lib/s3.js';

export interface ExportScheduleConfig {
  recipient: string;
  remote: string;
  cronExpression: string;
  keepMonths: number;
  latestPerRepo: number;
  timezone?: string;
}

/** Reads export settings from the environment; returns null when disabled. */
export function readExportConfig(env = process.env): ExportScheduleConfig | null {
  if (env.EXPORT_ENABLED !== 'true') return null;

  const recipient = env.AGE_RECIPIENT?.trim();
  const remote = env.RCLONE_REMOTE?.trim();
  if (!recipient || !remote) {
    console.error('[export] EXPORT_ENABLED is true but AGE_RECIPIENT or RCLONE_REMOTE is missing');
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
    remote,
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
        const result = await runDriveExport(db, storage, config.recipient, {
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

        if (result.exported.length > 0) {
          const upload = await uploadExport(
            config.remote,
            result.outputDir,
            result.folderName,
            config.keepMonths
          );
          console.log(
            `[export] uploaded ${result.exported.length} snapshot(s) to ${config.remote}/${result.folderName}`
          );
          if (upload.pruned.length > 0) {
            console.log(`[export] pruned old folders: ${upload.pruned.join(', ')}`);
          }
        } else {
          console.error('[export] nothing to upload');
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
    `[export] scheduled "${config.cronExpression}"${config.timezone ? ` (${config.timezone})` : ''} -> ${config.remote}`
  );
  return task;
}
