import { loadEnvFile } from './lib/load-env.js';

// Load the nearest `.env` before any module that reads process.env at import
// time (the database client is the important one).
loadEnvFile();

import('./server.js').catch((err) => {
  console.error(err);
  process.exit(1);
});
