import { createClient, type Client } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { getEnv } from '../env.js';
import * as schema from './schema.js';

export type Db = LibSQLDatabase<typeof schema>;

let client: Client | null = null;
let db: Db | null = null;

export function createDb(url: string, authToken?: string): { client: Client; db: Db } {
  if (url.startsWith('file:')) {
    const path = url.slice('file:'.length);
    if (path && path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  }
  const c = createClient({ url, authToken });
  return { client: c, db: drizzle(c, { schema }) };
}

/** Conexão única por instância de função (reaproveitada pelo Fluid compute). */
export function getDb(): Db {
  if (db) return db;
  const env = getEnv();
  const created = createDb(env.databaseUrl, env.TURSO_AUTH_TOKEN);
  client = created.client;
  db = created.db;
  return db;
}

export function getClient(): Client {
  getDb();
  return client!;
}

/** Injeta um banco (testes de integração). */
export function setDbForTesting(next: { client: Client; db: Db } | null): void {
  client = next?.client ?? null;
  db = next?.db ?? null;
}
