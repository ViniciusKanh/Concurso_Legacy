/**
 * Verifica se o bundle do cliente (dist/) contém segredos ou código de servidor.
 * Executar após `npm run build`. Falha (exit 1) se encontrar qualquer ocorrência.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SECRET_VARS = [
  'AUTH_SECRET',
  'TURSO_AUTH_TOKEN',
  'TURSO_DATABASE_URL',
  'GEMINI_API_KEY',
  'YOUTUBE_API_KEY',
];
const FORBIDDEN_MARKERS = [
  '@libsql/client',
  'password_hash',
  'drizzle-orm/libsql',
  'node:crypto',
  'scrypt$',
  'AUTH_SECRET',
  'TURSO_AUTH_TOKEN',
  'GEMINI_API_KEY',
];

const values = new Map();
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m && SECRET_VARS.includes(m[1]) && m[2].length >= 8) values.set(m[1], m[2]);
  }
}
for (const k of SECRET_VARS) if (process.env[k] && process.env[k].length >= 8) values.set(k, process.env[k]);

function* walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(js|css|html|json|map|txt|webmanifest)$/.test(f)) yield p;
  }
}

if (!existsSync('dist')) {
  console.error('dist/ não encontrado: execute npm run build antes.');
  process.exit(1);
}
const problems = [];
for (const file of walk('dist')) {
  const text = readFileSync(file, 'utf8');
  for (const [name, value] of values) if (text.includes(value)) problems.push(`${file}: valor de ${name}`);
  for (const marker of FORBIDDEN_MARKERS)
    if (text.includes(marker)) problems.push(`${file}: marcador de servidor "${marker}"`);
}
if (problems.length) {
  console.error('FALHA — possíveis segredos/código de servidor no bundle:\n' + problems.join('\n'));
  process.exit(1);
}
console.info(`OK — nenhum segredo (${values.size} valores verificados) ou marcador de servidor no bundle.`);
