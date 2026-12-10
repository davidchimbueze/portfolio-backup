import { describe, expect, it } from 'vitest';
import { readExportConfig } from '../src/worker/export-scheduler.js';

const recipient = 'age1example';

describe('export scheduler configuration', () => {
  it('stays off unless EXPORT_ENABLED is exactly true', () => {
    expect(readExportConfig({})).toBeNull();
    expect(readExportConfig({ EXPORT_ENABLED: 'false' })).toBeNull();
  });

  it('requires a recipient and an rclone remote', () => {
    expect(readExportConfig({ EXPORT_ENABLED: 'true', RCLONE_REMOTE: 'gdrive:x' })).toBeNull();
    expect(readExportConfig({ EXPORT_ENABLED: 'true', AGE_RECIPIENT: recipient })).toBeNull();
  });

  it('applies sensible defaults for cron and retention', () => {
    const config = readExportConfig({
      EXPORT_ENABLED: 'true',
      AGE_RECIPIENT: recipient,
      RCLONE_REMOTE: 'gdrive:PortfolioBackups',
    });
    expect(config).not.toBeNull();
    expect(config?.cronExpression).toBe('0 3 1 * *');
    expect(config?.keepMonths).toBe(6);
    expect(config?.latestPerRepo).toBe(1);
  });

  it('rejects an invalid cron expression', () => {
    const config = readExportConfig({
      EXPORT_ENABLED: 'true',
      AGE_RECIPIENT: recipient,
      RCLONE_REMOTE: 'gdrive:x',
      EXPORT_CRON: 'not a cron',
    });
    expect(config).toBeNull();
  });
});
