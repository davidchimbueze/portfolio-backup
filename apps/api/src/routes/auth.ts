import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { eq } from 'drizzle-orm';

type RegistrationResponseParam = Parameters<typeof verifyRegistrationResponse>[0]['response'];
type AuthenticationResponseParam = Parameters<typeof verifyAuthenticationResponse>[0]['response'];
type AllowCredentialList = NonNullable<
  Parameters<typeof generateAuthenticationOptions>[0]['allowCredentials']
>;
type TransportType = NonNullable<AllowCredentialList[number]['transports']>[number];
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Database } from '../db/index.js';
import { ownerAuth } from '../db/schema.js';
import {
  CHALLENGE_COOKIE_NAME,
  CHALLENGE_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createChallengeToken,
  createSessionToken,
  verifyBootstrapSetupToken,
  verifyChallengeToken,
} from '../lib/crypto.js';
import { requireOwnerSession } from '../middleware/auth.js';

const setupTokenSchema = z.object({
  setupToken: z.string().min(1),
});

const registerVerifySchema = z.object({
  setupToken: z.string().min(1),
  response: z.unknown(),
});

const loginVerifySchema = z.object({
  response: z.unknown(),
});

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export async function registerAuthRoutes(app: FastifyInstance, db: Database): Promise<void> {
  const rpID = process.env.RP_ID ?? 'localhost';
  const expectedOrigin = process.env.RP_ORIGIN ?? 'http://localhost:3000';
  const sessionSecret = process.env.SESSION_SECRET ?? 'dev-session-secret-change-me';
  const bootstrapToken = (process.env.BOOTSTRAP_SETUP_TOKEN ?? '')
    .trim()
    .replace(/^["']|["']$/g, '');

  app.get('/api/auth/status', async () => {
    const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    return { initialized: Boolean(owner?.passkeyCredentialId) };
  });

  app.post(
    '/api/auth/passkey/register/options',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      if (!bootstrapToken) {
        return reply.code(500).send({ error: 'BOOTSTRAP_SETUP_TOKEN is not configured on the backend' });
      }
      const parsed = setupTokenSchema.safeParse(request.body);
      const provided = parsed.success ? parsed.data.setupToken.trim() : '';
      if (!parsed.success || !verifyBootstrapSetupToken(provided, bootstrapToken)) {
        return reply.code(403).send({
          error: `Invalid setup token (server length: ${bootstrapToken.length}, received length: ${provided.length})`,
        });
      }

      const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
      if (owner?.passkeyCredentialId) {
        return reply.code(403).send({ error: 'Passkey already registered' });
      }

      try {
        const options = await generateRegistrationOptions({
          rpName: 'Personal Portfolio Admin',
          rpID,
          userName: 'owner',
          attestationType: 'none',
          authenticatorSelection: {
            residentKey: 'preferred',
            userVerification: 'preferred',
          },
        });

        const challengeCookie = createChallengeToken(options.challenge, sessionSecret);
        reply.setCookie(CHALLENGE_COOKIE_NAME, challengeCookie, cookieOptions(CHALLENGE_TTL_SECONDS));
        return options;
      } catch (err) {
        request.log.error(err, 'generateRegistrationOptions failed');
        return reply.code(500).send({
          error: err instanceof Error ? err.message : 'Failed to generate registration options',
        });
      }
    }
  );

  app.post(
    '/api/auth/passkey/register/verify',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const parsed = registerVerifySchema.safeParse(request.body);
      if (!parsed.success || !verifyBootstrapSetupToken(parsed.data.setupToken.trim(), bootstrapToken)) {
        return reply.code(403).send({ error: 'Invalid setup token' });
      }

      const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
      if (owner?.passkeyCredentialId) {
        return reply.code(403).send({ error: 'Passkey already registered' });
      }

      const expectedChallenge = verifyChallengeToken(
        request.cookies?.[CHALLENGE_COOKIE_NAME],
        sessionSecret
      );
      if (!expectedChallenge) {
        return reply.code(400).send({ error: 'Missing or expired registration challenge' });
      }

      try {
        const regResponse = parsed.data.response as RegistrationResponseParam;
        const verification = await verifyRegistrationResponse({
          response: regResponse,
          expectedChallenge,
          expectedOrigin,
          expectedRPID: rpID,
          requireUserVerification: false,
        });

        if (!verification.verified || !verification.registrationInfo) {
          return reply.code(400).send({ error: 'Passkey verification failed' });
        }

        const { credential } = verification.registrationInfo;
        await db
          .insert(ownerAuth)
          .values({
            id: 1,
            passkeyCredentialId: credential.id,
            passkeyPublicKey: Buffer.from(credential.publicKey).toString('base64url'),
            passkeyCounter: credential.counter,
            transports: credential.transports ?? [],
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: ownerAuth.id,
            set: {
              passkeyCredentialId: credential.id,
              passkeyPublicKey: Buffer.from(credential.publicKey).toString('base64url'),
              passkeyCounter: credential.counter,
              transports: credential.transports ?? [],
              updatedAt: new Date(),
            },
          });

        reply.clearCookie(CHALLENGE_COOKIE_NAME, { path: '/' });
        reply.setCookie(SESSION_COOKIE_NAME, createSessionToken(sessionSecret), cookieOptions(SESSION_TTL_SECONDS));
        return { ok: true };
      } catch (err) {
        request.log.error(err, 'verifyRegistrationResponse failed');
        return reply.code(400).send({
          error: err instanceof Error ? err.message : 'Passkey registration verification failed',
        });
      }
    }
  );

  app.post(
    '/api/auth/passkey/login/options',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (_request, reply) => {
      const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
      if (!owner?.passkeyCredentialId) {
        return reply.code(400).send({ error: 'No passkey registered' });
      }

      const options = await generateAuthenticationOptions({
        rpID,
        allowCredentials: [
          {
            id: owner.passkeyCredentialId,
            transports: (owner.transports ?? []) as TransportType[],
          },
        ],
        userVerification: 'preferred',
      });

      const challengeCookie = createChallengeToken(options.challenge, sessionSecret);
      reply.setCookie(CHALLENGE_COOKIE_NAME, challengeCookie, cookieOptions(CHALLENGE_TTL_SECONDS));
      return options;
    }
  );

  app.post(
    '/api/auth/passkey/login/verify',
    { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } },
    async (request, reply) => {
      const parsed = loginVerifySchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'Invalid payload' });
      }

      const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
      if (!owner?.passkeyCredentialId || !owner.passkeyPublicKey) {
        return reply.code(401).send({ error: 'No passkey registered' });
      }

      const expectedChallenge = verifyChallengeToken(
        request.cookies?.[CHALLENGE_COOKIE_NAME],
        sessionSecret
      );
      if (!expectedChallenge) {
        return reply.code(401).send({ error: 'Missing or expired login challenge' });
      }

      const authResponse = parsed.data.response as AuthenticationResponseParam;
      const verification = await verifyAuthenticationResponse({
        response: authResponse,
        expectedChallenge,
        expectedOrigin,
        expectedRPID: rpID,
        requireUserVerification: false,
        credential: {
          id: owner.passkeyCredentialId,
          publicKey: new Uint8Array(Buffer.from(owner.passkeyPublicKey, 'base64url')),
          counter: owner.passkeyCounter ?? 0,
          transports: (owner.transports ?? []) as TransportType[],
        },
      });

      if (!verification.verified) {
        return reply.code(401).send({ error: 'Authentication failed' });
      }

      await db
        .update(ownerAuth)
        .set({
          passkeyCounter: verification.authenticationInfo.newCounter,
          updatedAt: new Date(),
        })
        .where(eq(ownerAuth.id, 1));

      reply.clearCookie(CHALLENGE_COOKIE_NAME, { path: '/' });
      reply.setCookie(SESSION_COOKIE_NAME, createSessionToken(sessionSecret), cookieOptions(SESSION_TTL_SECONDS));
      return { ok: true };
    }
  );

  app.post('/api/auth/logout', { preHandler: requireOwnerSession }, async (_request, reply) => {
    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', { preHandler: requireOwnerSession }, async () => {
    const [owner] = await db.select().from(ownerAuth).where(eq(ownerAuth.id, 1));
    return {
      authenticated: true,
      githubInstallationId: owner?.githubInstallationId ?? null,
    };
  });
}
