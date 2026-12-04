import { eq } from 'drizzle-orm';
import { db, sqlClient } from '../db/index.js';
import { ownerAuth } from '../db/schema.js';

async function main(): Promise<void> {
  await db
    .update(ownerAuth)
    .set({
      passkeyCredentialId: null,
      passkeyPublicKey: null,
      passkeyCounter: null,
      transports: null,
      updatedAt: new Date(),
    })
    .where(eq(ownerAuth.id, 1));

  console.log('Cleared owner passkey credentials. Re-register at /admin/login with BOOTSTRAP_SETUP_TOKEN.');
  await sqlClient.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
