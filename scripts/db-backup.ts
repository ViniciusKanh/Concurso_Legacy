/**
 * Cópia de segurança do banco configurado (.env → Turso ou banco local) em backups/ (fora do Git).
 *   npm run db:backup
 * O arquivo contém dados pessoais: guarde-o em local seguro e cifrado e apague cópias antigas.
 * O Turso também mantém recuperação para um ponto no tempo conforme o plano (veja o README).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getClient } from '../server/db/client.js';
import { getEnv } from '../server/env.js';
import { dumpDatabase } from './lib/dump.js';

const env = getEnv();
const target = env.databaseUrl.startsWith('file:') ? 'banco local' : 'Turso remoto';
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const file = join('backups', `concurso-legacy-${stamp}.sql`);
const t0 = Date.now();
const { sql, counts } = await dumpDatabase(getClient());
mkdirSync('backups', { recursive: true });
writeFileSync(file, sql, { mode: 0o600 });
const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.info(
  `Backup de ${target}: ${Object.keys(counts).length} tabelas, ${total} linhas → ${file} (${Math.round(sql.length / 1024)} KB, ${Date.now() - t0} ms)`,
);
console.info('Teste a restauração com: npm run db:restore-test -- ' + file);
