import type { FastifyReply, FastifyRequest } from 'fastify';
import { SESSION_COOKIE_NAME, verifySessionToken } from '../lib/crypto.js';

export async function requireOwnerSession(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const secret = process.env.SESSION_SECRET ?? '';
  const cookieVal = request.cookies?.[SESSION_COOKIE_NAME];
  const session = verifySessionToken(cookieVal, secret);
  if (!session) {
    await reply.code(401).send({ error: 'Unauthorized' });
  }
}
