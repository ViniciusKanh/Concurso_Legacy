/**
 * Gera o arquivo .env.vercel (NÃO versionado) com tudo que a aplicação precisa na Vercel:
 *   npm run env:vercel
 *   npm run env:vercel -- --origin=https://seu-app.vercel.app
 *
 * O que faz:
 * 1. Lê o seu .env e confere o Turso (obrigatório em produção) e as migrações aplicadas.
 * 2. Garante uma SECRETS_ENCRYPTION_KEY dedicada (cria e grava no .env se faltar) e recifra com ela as
 *    chaves salvas no painel — assim o mesmo banco funciona no seu PC e na Vercel.
 * 3. Gera um AUTH_SECRET exclusivo de produção (mantém o anterior se o .env.vercel já existir;
 *    use --rotate para trocar, o que encerra as sessões abertas na produção).
 * Nenhum valor secreto é impresso no terminal.
 */
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { getDb } from '../server/db/client.js';
import { getMigrationStatus } from '../server/db/migrate.js';
import { getSecretStatus, rekeySecrets } from '../server/services/secrets-store.js';
import { ask, closePrompt } from './lib/prompt.js';

function parseEnv(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    let v = m[2]!;
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out.set(m[1]!, v);
  }
  return out;
}

const args = process.argv.slice(2);
const rotate = args.includes('--rotate');
let origin = args.find((a) => a.startsWith('--origin='))?.slice('--origin='.length) ?? '';

if (!existsSync('.env')) {
  console.error('Arquivo .env não encontrado. Rode "npm run setup" primeiro.');
  process.exit(1);
}
const local = parseEnv(readFileSync('.env', 'utf8'));
const turl = local.get('TURSO_DATABASE_URL') ?? '';
const ttoken = local.get('TURSO_AUTH_TOKEN') ?? '';
if (!turl.startsWith('libsql://') || !ttoken) {
  console.error(
    'O .env precisa de TURSO_DATABASE_URL (libsql://...) e TURSO_AUTH_TOKEN. Rode "npm run setup".',
  );
  process.exit(1);
}

// 1) Migrações
const db = getDb();
const mig = await getMigrationStatus(db);
if (mig.pending.length) {
  console.error(
    `O Turso está sem as migrações ${mig.pending.join(', ')}. Rode "npm run db:migrate" e repita.`,
  );
  process.exit(1);
}
console.info('✔ Turso acessível e com todas as migrações aplicadas.');

// 2) Chave de cifra dedicada + recifragem
let encKey = local.get('SECRETS_ENCRYPTION_KEY') ?? '';
if (!encKey) {
  encKey = randomBytes(32).toString('base64');
  appendFileSync(
    '.env',
    `\n# Chave de cifra das chaves salvas no painel (igual no .env e na Vercel). Não perca nem troque.\nSECRETS_ENCRYPTION_KEY=${encKey}\n`,
  );
  console.info('✔ SECRETS_ENCRYPTION_KEY criada e gravada no seu .env (reinicie o "npm run dev" depois).');
}
process.env.SECRETS_ENCRYPTION_KEY = encKey;
const rk = await rekeySecrets(db);
if (rk.migrated.length)
  console.info(`✔ Chaves do painel recifradas com a chave dedicada: ${rk.migrated.join(', ')}.`);
if (rk.unreadable.length)
  console.info(
    `⚠ Não foi possível ler: ${rk.unreadable.join(', ')}. Recadastre-as no painel depois do deploy.`,
  );

// 3) AUTH_SECRET de produção
const previous = existsSync('.env.vercel')
  ? parseEnv(readFileSync('.env.vercel', 'utf8'))
  : new Map<string, string>();
const prodSecret =
  !rotate && (previous.get('AUTH_SECRET') ?? '').length >= 32
    ? previous.get('AUTH_SECRET')!
    : randomBytes(48).toString('base64url');
if (!origin) origin = previous.get('APP_ORIGIN') ?? '';
if (!origin && process.stdin.isTTY) {
  origin = (
    await ask(
      'Endereço público do app (ex.: https://concurso-legacy.vercel.app) — Enter para deixar em branco: ',
    )
  ).trim();
}
closePrompt();
if (origin) {
  try {
    origin = new URL(origin).origin;
  } catch {
    console.error('Endereço inválido; APP_ORIGIN ficará em branco.');
    origin = '';
  }
}

// Chaves de API: o painel (no banco) já atende a produção; só copia do .env o que não estiver no painel.
const extras: string[] = [];
for (const name of ['GEMINI_API_KEY', 'YOUTUBE_API_KEY'] as const) {
  const st = await getSecretStatus(db, name);
  const fromEnv = local.get(name);
  if (st.source !== 'painel' && fromEnv) extras.push(`${name}=${fromEnv}`);
}

const lines = [
  '# Concurso Legacy — variáveis para a Vercel (Production e Preview).',
  '# Gerado por "npm run env:vercel". NÃO versionar, NÃO compartilhar.',
  '# Vercel › Project › Settings › Environment Variables › "Import .env" (ou cole o conteúdo).',
  '',
  'TURSO_DATABASE_URL=' + turl,
  'TURSO_AUTH_TOKEN=' + ttoken,
  'AUTH_SECRET=' + prodSecret,
  'SECRETS_ENCRYPTION_KEY=' + encKey,
  origin
    ? 'APP_ORIGIN=' + origin
    : '# APP_ORIGIN=https://seu-app.vercel.app   (opcional; preencha após o 1º deploy)',
  ...extras,
  '',
  '# Não adicione AUTH_DEV_EMAIL_LOG na Vercel. O modelo Gemini é escolhido no painel (Configurações).',
  '',
];
writeFileSync('.env.vercel', lines.join('\n'), { mode: 0o600 });
console.info(
  `✔ .env.vercel gerado (${lines.filter((l) => /^[A-Z]/.test(l)).length} variáveis). Nenhum valor foi exibido aqui.`,
);
console.info('Próximo passo: importe o arquivo na Vercel e faça o deploy.');
process.exit(0);
