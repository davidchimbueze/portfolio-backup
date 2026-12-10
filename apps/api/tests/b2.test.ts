import { describe, expect, it } from 'vitest';
import { missingB2Keys, readB2Config } from '../src/lib/b2.js';

const fullEnv = {
  B2_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com/',
  B2_REGION: 'us-west-004',
  B2_BUCKET: 'portfolio-offsite',
  B2_KEY_ID: 'key-id',
  B2_APP_KEY: 'app-key',
};

describe('Backblaze B2 configuration', () => {
  it('requires all five variables', () => {
    expect(readB2Config({})).toBeNull();
    expect(missingB2Keys({})).toEqual([
      'B2_ENDPOINT',
      'B2_REGION',
      'B2_BUCKET',
      'B2_KEY_ID',
      'B2_APP_KEY',
    ]);
    expect(readB2Config({ ...fullEnv, B2_APP_KEY: '  ' })).toBeNull();
    expect(missingB2Keys({ ...fullEnv, B2_APP_KEY: '' })).toEqual(['B2_APP_KEY']);
  });

  it('trims values and removes a trailing slash from the endpoint', () => {
    const config = readB2Config({ ...fullEnv, B2_BUCKET: ' portfolio-offsite ' });
    expect(config).toEqual({
      endpoint: 'https://s3.us-west-004.backblazeb2.com',
      region: 'us-west-004',
      bucket: 'portfolio-offsite',
      keyId: 'key-id',
      appKey: 'app-key',
    });
  });
});
