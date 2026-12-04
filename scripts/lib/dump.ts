/** Dump SQL portátil de um banco libSQL/Turso (esquema + dados), sem depender da CLI do Turso. */
import type { Client, InValue } from '@libsql/client';

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;

function literal(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (v instanceof ArrayBuffer) return `X'${Buffer.from(v).toString('hex')}'`;
  if (ArrayBuffer.isView(v)) return `X'${Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('hex')}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

export interface DumpResult {
  sql: string;
  counts: Record<string, number>;
}

export async function dumpDatabase(c: Client): Promise<DumpResult> {
  const objs = await c.execute(
    "select type, name, tbl_name, sql from sqlite_master where sql is not null and name not like 'sqlite_%' and name not like '_litestream%' and name not like 'libsql_%' order by case type when 'table' then 0 else 1 end, name",
  );
  const tables = objs.rows.filter((r) => r.type === 'table').map((r) => String(r.name));
  const out: string[] = ['PRAGMA foreign_keys=OFF;', 'BEGIN TRANSACTION;'];
  const counts: Record<string, number> = {};
  for (const r of objs.rows.filter((x) => x.type === 'table')) out.push(`${String(r.sql)};`);
  for (const t of tables) {
    const rows = await c.execute(`select * from ${q(t)}`);
    counts[t] = rows.rows.length;
    for (const row of rows.rows) {
      const vals = rows.columns.map((col) => literal((row as unknown as Record<string, InValue>)[col]));
      out.push(`INSERT INTO ${q(t)} (${rows.columns.map(q).join(', ')}) VALUES (${vals.join(', ')});`);
    }
  }
  for (const r of objs.rows.filter((x) => x.type !== 'table')) out.push(`${String(r.sql)};`);
  out.push('COMMIT;');
  return { sql: `-- contagens: ${JSON.stringify(counts)}\n${out.join('\n')}\n`, counts };
}
