import { migrate } from 'drizzle-orm/libsql/migrator';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import type { Db } from './client.js';
import { seedCatalog } from './seed-catalog.js';

export const MIGRATIONS_FOLDER = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../drizzle');

/** Aplica migrações versionadas (não destrutivas) e o catálogo estático de conquistas. */
export async function runMigrations(db: Db, folder = MIGRATIONS_FOLDER): Promise<void> {
  await migrate(db, { migrationsFolder: folder });
  await seedCatalog(db);
}
