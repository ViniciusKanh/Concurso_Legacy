import { sql } from 'drizzle-orm';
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

export interface MigrationStatus {
  expected: number;
  applied: number;
  pending: string[];
}

/** Compara o diário de migrações do repositório com o que foi aplicado no banco (sem alterar nada). */
export async function getMigrationStatus(db: Db, folder = MIGRATIONS_FOLDER): Promise<MigrationStatus> {
  const { readFileSync } = await import('node:fs');
  const journal = JSON.parse(readFileSync(`${folder}/meta/_journal.json`, 'utf8')) as {
    entries: Array<{ tag: string; when: number }>;
  };
  let lastApplied = 0;
  let applied = 0;
  try {
    const rows = await db.all<{ created_at: number; n: number }>(
      sql`select max(created_at) as created_at, count(*) as n from __drizzle_migrations`,
    );
    lastApplied = Number(rows[0]?.created_at ?? 0);
    applied = Number(rows[0]?.n ?? 0);
  } catch {
    // tabela de controle inexistente: nenhuma migração aplicada
  }
  const pending = journal.entries.filter((e) => e.when > lastApplied).map((e) => e.tag);
  return { expected: journal.entries.length, applied, pending };
}
