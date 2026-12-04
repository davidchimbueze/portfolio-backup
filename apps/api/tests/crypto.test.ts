import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  createChallengeToken,
  createSessionToken,
  verifyBootstrapSetupToken,
  verifyChallengeToken,
  verifyGitHubWebhookSignature,
  verifySessionToken,
} from '../src/lib/crypto.js';

describe('crypto helpers', () => {
  const secret = 'test-secret-key-at-least-32-chars-long';

  it('verifies valid GitHub HMAC-SHA256 webhook signatures and rejects tampered payloads', () => {
    const body = Buffer.from(JSON.stringify({ ref: 'refs/heads/main' }));
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');

    expect(verifyGitHubWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyGitHubWebhookSignature(Buffer.from('{"ref":"refs/heads/evil"}'), sig, secret)).toBe(false);
    expect(verifyGitHubWebhookSignature(body, 'sha1=abc', secret)).toBe(false);
    expect(verifyGitHubWebhookSignature(body, undefined, secret)).toBe(false);
  });

  it('verifies BOOTSTRAP_SETUP_TOKEN in constant time', () => {
    expect(verifyBootstrapSetupToken('abc123', 'abc123')).toBe(true);
    expect(verifyBootstrapSetupToken('abc124', 'abc123')).toBe(false);
    expect(verifyBootstrapSetupToken(undefined, 'abc123')).toBe(false);
    expect(verifyBootstrapSetupToken('abc', '')).toBe(false);
  });

  it('creates and verifies 7-day session tokens and rejects expired or tampered tokens', () => {
    const now = 1_700_000_000;
    const token = createSessionToken(secret, now);

    const decoded = verifySessionToken(token, secret, now + 100);
    expect(decoded).toEqual({
      sub: 'owner',
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    });

    expect(verifySessionToken(token, secret, now + SESSION_TTL_SECONDS)).toBeNull();
    expect(verifySessionToken(token + 'x', secret, now)).toBeNull();
    expect(verifySessionToken('invalid.token', secret, now)).toBeNull();
    expect(verifySessionToken(undefined, secret, now)).toBeNull();
  });

  it('creates and verifies 5-minute WebAuthn challenge tokens', () => {
    const now = 1_700_000_000;
    const token = createChallengeToken('random-challenge-xyz', secret, now);

    expect(verifyChallengeToken(token, secret, now + 10)).toBe('random-challenge-xyz');
    expect(verifyChallengeToken(token, secret, now + CHALLENGE_TTL_SECONDS)).toBeNull();
    expect(verifyChallengeToken(token + 'a', secret, now)).toBeNull();
  });
});
