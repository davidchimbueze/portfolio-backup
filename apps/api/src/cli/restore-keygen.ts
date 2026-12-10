/**
 * Creates an age key pair for encrypted offsite exports.
 *
 *   npm run restore:keygen --workspace=apps/api
 *
 * Store the identity (AGE-SECRET-KEY-...) offline, for example on a printed
 * page or a password manager. Put only the recipient (age1...) in the server
 * environment as AGE_RECIPIENT. Losing the identity makes old exports
 * unreadable; leaking it makes them readable to anyone with the files.
 */
import { generateAgeKeyPair } from '../lib/export-crypto.js';

const { identity, recipient } = await generateAgeKeyPair();

console.log('age key pair');
console.log('');
console.log(`recipient: ${recipient}`);
console.log(`identity:  ${identity}`);
console.log('');
console.log('1. Put the recipient in the server environment:');
console.log(`   AGE_RECIPIENT=${recipient}`);
console.log('2. Store the identity offline. Never commit it and never put it on the server.');
console.log('3. Restore an export later with:');
console.log('   npm run restore:open --workspace=apps/api -- --file <name>.bundle.age --identity <identity-file>');
