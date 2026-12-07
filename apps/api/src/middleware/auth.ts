import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  SESSION_COOKIE_NAME,
  verifyApiTokenHash,
  verifySessionToken,
} from '../lib/crypto.js';

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;
const UNAUTHORIZED_HEADERS = { 'WWW-Authenticate': 'Bearer realm="portfolio-admin"' };

/** Extracts the token from an `Authorization: Bearer <token>` header. */
function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = BEARER_PATTERN.exec(header.trim());
  const token = match?.[1]?.trim();
  return token || null;
}

/**
 * Authorizes the single owner via either:
 * - `Authorization: Bearer <token>` for automation clients, verified
 *   against `ADMIN_API_TOKEN_HASH` (SHA-256 hex, constant-time comparison), or
 * - the existing HMAC-signed `portfolio_session` cookie minted by WebAuthn.
 *
 * A present-but-invalid bearer token is rejected without falling back to the
 * cookie, so a stale token cannot silently ride on a browser session.
 */
export async function requireOwnerSession(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply | void> {
  const bearerToken = extractBearerToken(request.headers.authorization);
  if (bearerToken) {
    if (verifyApiTokenHash(bearerToken, process.env.ADMIN_API_TOKEN_HASH)) {
      return;
    }
    return reply.headers(UNAUTHORIZED_HEADERS).code(401).send({ error: 'Unauthorized' });
  }

  const secret = process.env.SESSION_SECRET ?? '';
  const session = verifySessionToken(request.cookies?.[SESSION_COOKIE_NAME], secret);
  if (session) {
    return;
  }

  return reply.headers(UNAUTHORIZED_HEADERS).code(401).send({ error: 'Unauthorized' });
}
