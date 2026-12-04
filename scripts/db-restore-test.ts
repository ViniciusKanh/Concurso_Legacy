/**
 * Teste de restauração: aplica um backup num banco TEMPORÁRIO local e confere as contagens de cada tabela.
 * Nunca escreve no Turso.   npm run db:restore-test -- backups/arquivo.sql
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';

const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!file) {
  console.error('Uso: npm run db:restore-test -- backups/concurso-legacy-AAAA-MM-DD-HH-MM.sql');
  process.exit(1);
}
const sql = readFileSync(file, 'utf8');
const expected = JSON.parse(/^-- contagens: (.*)$/m.exec(sql)?.[1] ?? '{}') as Record<string, number>;
const dir = mkdtempSync(join(tmpdir(), 'cl-restore-'));
const c = createClient({ url: `file:${join(dir, 'restore.db')}` });
try {
  await c.executeMultiple(sql);
  let ok = true;
  for (const [t, n] of Object.entries(expected)) {
    const r = await c.execute(`select count(*) as n from "${t.replace(/"/g, '""')}"`);
    const got = Number(r.rows[0]?.n ?? -1);
    if (got !== n) {
      ok = false;
      console.error(`  ✗ ${t}: esperado ${n}, restaurado ${got}`);
    }
  }
  const integrity = await c.execute('pragma integrity_check');
  const fk = await c.execute('pragma foreign_key_check');
  console.info(
    ok && String(integrity.rows[0]?.[0]) === 'ok'
      ? `Restauração OK: ${Object.keys(expected).length} tabelas conferidas, integridade "ok", ${fk.rows.length} pendência(s) de chave estrangeira.`
      : 'Restauração com DIFERENÇAS — veja acima.',
  );
  if (!ok) process.exitCode = 1;
} finally {
  c.close();
  rmSync(dir, { recursive: true, force: true });
}
