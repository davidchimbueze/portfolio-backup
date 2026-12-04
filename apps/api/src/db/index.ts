import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/portfolio_backup';

export const sqlClient = postgres(connectionString, { max: 10 });
export const db = drizzle(sqlClient, { schema });
export type Database = typeof db;
