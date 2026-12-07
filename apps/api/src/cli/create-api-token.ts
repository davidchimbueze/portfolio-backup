import crypto from 'node:crypto';
import { hashApiToken } from '../lib/crypto.js';

/**
 * Generates a new Owner API Token and its SHA-256 hash.
 *
 * The plaintext token is given to the automation client; only the hash goes
 * into the API's `ADMIN_API_TOKEN_HASH`. Re-running this command creates a new
 * token, so store the printed values immediately.
 */
function main(): void {
  const token = crypto.randomBytes(32).toString('base64url');
  const hash = hashApiToken(token);

  console.log('Owner API Token generated. Store these values separately.\n');
  console.log('# Automation client');
  console.log(`PORTFOLIO_API_TOKEN=${token}\n`);
  console.log('# apps/api environment (local .env / Render dashboard)');
  console.log(`ADMIN_API_TOKEN_HASH=${hash}\n`);
  console.log(
    'The API stores only the hash. Rotating this token means updating both values and redeploying the API.'
  );
}

main();
