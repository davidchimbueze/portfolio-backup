import { describe, expect, it } from 'vitest';
import { readExportConfig } from '../src/worker/export-scheduler.js';

const recipient = 'age1example';
const b2 = {
  B2_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
  B2_REGION: 'us-west-004',
  B2_BUCKET: 'portfolio-offsite',
  B2_KEY_ID: 'key-id',
  B2_APP_KEY: 'app-key',
};

describe('export scheduler configuration', () => {
  it('stays off unless EXPORT_ENABLED is exactly true', () => {
    expect(readExportConfig({})).toBeNull();
    expect(readExportConfig({ EXPORT_ENABLED: 'false', ...b2, AGE_RECIPIENT: recipient })).toBeNull();
  });

  it('requires the age recipient', () => {
    expect(readExportConfig({ EXPORT_ENABLED: 'true', ...b2 })).toBeNull();
  });

  it('requires every Backblaze B2 variable', () => {
    expect(
      readExportConfig({
        EXPORT_ENABLED: 'true',
        AGE_RECIPIENT: recipient,
        ...b2,
        B2_APP_KEY: '',
      })
    ).toBeNull();
  });

  it('applies sensible defaults for cron and retention', () => {
    const config = readExportConfig({
      EXPORT_ENABLED: 'true',
      AGE_RECIPIENT: recipient,
      ...b2,
    });
    expect(config).not.toBeNull();
    expect(config?.cronExpression).toBe('0 0 1 * *');
    expect(config?.timezone).toBe('Africa/Lagos');
    expect(config?.keepMonths).toBe(6);
    expect(config?.latestPerRepo).toBe(1);
    expect(config?.b2.bucket).toBe('portfolio-offsite');
  });

  it('rejects an invalid cron expression', () => {
    const config = readExportConfig({
      EXPORT_ENABLED: 'true',
      AGE_RECIPIENT: recipient,
      ...b2,
      EXPORT_CRON: 'not a cron',
    });
    expect(config).toBeNull();
  });
});
