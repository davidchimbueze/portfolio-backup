import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createSessionToken,
  hashApiToken,
  verifyApiTokenHash,
} from '../src/lib/crypto.js';
import { requireOwnerSession } from '../src/middleware/auth.js';

const SESSION_SECRET = 'test-session-secret-at-least-32-characters';
const TOKEN = 'test-owner-api-token-with-high-entropy-1234567890';

describe('owner API token auth', () => {
  const originalHash = process.env.ADMIN_API_TOKEN_HASH;
  const originalSecret = process.env.SESSION_SECRET;
  let app: FastifyInstance;
  let handlerCalls = 0;

  async function buildApp(): Promise<FastifyInstance> {
    const instance = Fastify();
    await instance.register(cookie);
    instance.get(
      '/api/admin/ping',
      { preHandler: requireOwnerSession },
      async () => {
        handlerCalls += 1;
        return { ok: true };
      }
    );
    return instance;
  }

  beforeEach(async () => {
    process.env.SESSION_SECRET = SESSION_SECRET;
    process.env.ADMIN_API_TOKEN_HASH = hashApiToken(TOKEN);
    handlerCalls = 0;
    app = await buildApp();
  });

  afterEach(async () => {
    await app.close();
    if (originalHash === undefined) {
      delete process.env.ADMIN_API_TOKEN_HASH;
    } else {
      process.env.ADMIN_API_TOKEN_HASH = originalHash;
    }
    if (originalSecret === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = originalSecret;
    }
  });

  it('hashes tokens to a stable SHA-256 hex digest', () => {
    expect(hashApiToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(verifyApiTokenHash(TOKEN, hashApiToken(TOKEN))).toBe(true);
    expect(verifyApiTokenHash(TOKEN, hashApiToken(TOKEN).toUpperCase())).toBe(true);
    expect(verifyApiTokenHash(TOKEN, `"${hashApiToken(TOKEN)}"`)).toBe(true);
    expect(verifyApiTokenHash('wrong', hashApiToken(TOKEN))).toBe(false);
    expect(verifyApiTokenHash(TOKEN, 'not-a-valid-hash')).toBe(false);
    expect(verifyApiTokenHash(undefined, hashApiToken(TOKEN))).toBe(false);
    expect(verifyApiTokenHash(TOKEN, undefined)).toBe(false);
  });

  it('accepts a valid bearer token without a session cookie', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: { authorization: `Bearer ${TOKEN}` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
    expect(handlerCalls).toBe(1);
  });

  it('treats the Bearer scheme case-insensitively', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: { authorization: `bearer ${TOKEN}` },
    });

    expect(response.statusCode).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it('rejects invalid, missing, and malformed bearer tokens without running the handler', async () => {
    const cases = [
      `Bearer ${TOKEN}-wrong`,
      'Bearer ',
      'Basic abc123',
      undefined,
    ];

    for (const authorization of cases) {
      const response = await app.inject({
        method: 'GET',
        url: '/api/admin/ping',
        headers: authorization ? { authorization } : {},
      });

      expect(response.statusCode).toBe(401);
      expect(response.headers['www-authenticate']).toContain('Bearer');
      expect(response.json()).toEqual({ error: 'Unauthorized' });
    }
    expect(handlerCalls).toBe(0);
  });

  it('keeps the existing session cookie flow working', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: {
        cookie: `portfolio_session=${createSessionToken(SESSION_SECRET)}`,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it('rejects an invalid bearer token even when a valid cookie is present', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: {
        authorization: `Bearer ${TOKEN}-wrong`,
        cookie: `portfolio_session=${createSessionToken(SESSION_SECRET)}`,
      },
    });

    expect(response.statusCode).toBe(401);
    expect(handlerCalls).toBe(0);
  });

  it('rejects the old token after rotation', async () => {
    const rotatedHash = hashApiToken('rotated-owner-api-token-0987654321');
    process.env.ADMIN_API_TOKEN_HASH = rotatedHash;

    const oldResponse = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    const newResponse = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: { authorization: 'Bearer rotated-owner-api-token-0987654321' },
    });

    expect(oldResponse.statusCode).toBe(401);
    expect(newResponse.statusCode).toBe(200);
    expect(handlerCalls).toBe(1);
  });

  it('keeps cookie auth working when the API token hash is not configured', async () => {
    delete process.env.ADMIN_API_TOKEN_HASH;

    const bearerResponse = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    const cookieResponse = await app.inject({
      method: 'GET',
      url: '/api/admin/ping',
      headers: {
        cookie: `portfolio_session=${createSessionToken(SESSION_SECRET)}`,
      },
    });

    expect(bearerResponse.statusCode).toBe(401);
    expect(cookieResponse.statusCode).toBe(200);
    expect(handlerCalls).toBe(1);
  });
});
