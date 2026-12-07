import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'portfolio_session';
export const CHALLENGE_COOKIE_NAME = 'webauthn_challenge';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const CHALLENGE_TTL_SECONDS = 60 * 5; // 5 minutes

export interface SessionPayload {
  sub: 'owner';
  iat: number;
  exp: number;
}

export interface ChallengePayload {
  challenge: string;
  exp: number;
}

function signData(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Verifies GitHub webhook X-Hub-Signature-256 header using constant-time comparison. */
export function verifyGitHubWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeStringEqual(expected, signatureHeader);
}

/** Verifies the environment-injected BOOTSTRAP_SETUP_TOKEN in constant time. */
export function verifyBootstrapSetupToken(provided: string | undefined, expected: string): boolean {
  if (!provided || !expected) {
    return false;
  }
  return timingSafeStringEqual(provided, expected);
}

/**
 * Hashes an Owner API Token for storage. The plaintext token is never stored
 * server-side; only this SHA-256 hex digest is kept in ADMIN_API_TOKEN_HASH.
 */
export function hashApiToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Verifies a presented token against the stored SHA-256 hex hash in constant
 * time. Missing values and malformed hashes fail closed.
 */
export function verifyApiTokenHash(
  token: string | undefined | null,
  expectedHash: string | undefined | null
): boolean {
  if (!token || !expectedHash) {
    return false;
  }
  const normalized = expectedHash
    .trim()
    .replace(/^["']|["']$/g, '')
    .toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    return false;
  }
  return timingSafeStringEqual(hashApiToken(token), normalized);
}

/** Creates an HMAC-signed 7-day owner session cookie value. */
export function createSessionToken(secret: string, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const payload: SessionPayload = {
    sub: 'owner',
    iat: nowSeconds,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signData(encoded, secret);
  return `${encoded}.${sig}`;
}

/** Verifies and decodes a session cookie value, returning null if invalid or expired. */
export function verifySessionToken(
  token: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = signData(encoded, secret);
  if (!timingSafeStringEqual(expectedSig, sig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (parsed.sub !== 'owner' || typeof parsed.exp !== 'number' || parsed.exp <= nowSeconds) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Creates an HMAC-signed 5-minute WebAuthn challenge cookie value. */
export function createChallengeToken(
  challenge: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const payload: ChallengePayload = {
    challenge,
    exp: nowSeconds + CHALLENGE_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signData(encoded, secret);
  return `${encoded}.${sig}`;
}

/** Verifies and decodes a WebAuthn challenge cookie value. */
export function verifyChallengeToken(
  token: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = signData(encoded, secret);
  if (!timingSafeStringEqual(expectedSig, sig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ChallengePayload;
    if (typeof parsed.challenge !== 'string' || typeof parsed.exp !== 'number' || parsed.exp <= nowSeconds) {
      return null;
    }
    return parsed.challenge;
  } catch {
    return null;
  }
}
