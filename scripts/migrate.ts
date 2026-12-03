/** Executa as migrações no banco configurado em TURSO_DATABASE_URL (ou .data/dev.db em desenvolvimento). */
import { getDb } from '../server/db/client.js';
import { getEnv } from '../server/env.js';
import { runMigrations } from '../server/db/migrate.js';

const env = getEnv();
const target = env.databaseUrl.startsWith('file:') ? env.databaseUrl : '(Turso remoto)';
console.info(`Aplicando migrações em ${target}...`);
await runMigrations(getDb());
console.info('Migrações aplicadas.');
