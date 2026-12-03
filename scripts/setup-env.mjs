/**
 * Assistente de configuração do .env local — Concurso Legacy.
 *   npm run setup
 * Pergunta cada variável, oculta a digitação de segredos e grava o arquivo .env
 * (ignorado pelo Git). Valores existentes são mantidos ao pressionar Enter.
 * Nunca imprime segredos. Para preview/produção use as Environment Variables da Vercel.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';

const FILE = '.env';

const FIELDS = [
  {
    name: 'TURSO_DATABASE_URL',
    secret: true,
    label: 'URL do banco Turso (libsql://...) — vazio = banco local',
    validate: (v) => !v || /^(libsql|https|wss):\/\//.test(v) || 'Use uma URL libsql://, https:// ou wss://',
  },
  {
    name: 'TURSO_AUTH_TOKEN',
    secret: true,
    label: 'Token do banco Turso',
    validate: (v, all) => !all.TURSO_DATABASE_URL || !!v || 'Obrigatório quando a URL do Turso é informada',
  },
  {
    name: 'GEMINI_API_KEY',
    secret: true,
    label: 'Chave da Gemini API (Google AI Studio)',
    validate: (v) => !v || v.length >= 20 || 'Chave muito curta',
  },
  {
    name: 'GEMINI_MODEL',
    secret: false,
    label: 'Modelo Gemini (ex.: identificador da documentação)',
    validate: (v) => !v || /^[a-zA-Z0-9.\-_/]+$/.test(v) || 'Caracteres inválidos',
  },
  {
    name: 'YOUTUBE_API_KEY',
    secret: true,
    label: 'Chave da YouTube Data API (opcional)',
    validate: () => true,
  },
  {
    name: 'APP_ORIGIN',
    secret: false,
    label: 'Endereço público do app (opcional, ex.: https://seu-app.vercel.app)',
    validate: (v) =>
      !v || /^https?:\/\/[^/]+$/.test(v) || 'Use apenas protocolo e domínio, sem barra no final',
  },
];

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
  return out;
}

const current = existsSync(FILE) ? parseEnv(readFileSync(FILE, 'utf8')) : {};
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: process.stdin.isTTY,
});
let muted = false;
// Enquanto um segredo é digitado, nada é ecoado na tela.
rl._writeToOutput = (text) => {
  if (!muted) rl.output.write(text);
};
const queue = [];
let waiter = null;
let closed = false;
rl.on('line', (line) => {
  if (waiter) {
    const w = waiter;
    waiter = null;
    w(line);
  } else queue.push(line);
});
rl.on('close', () => {
  closed = true;
  if (waiter) waiter(null);
});

function ask(question, secret) {
  rl.output.write(question);
  muted = secret;
  return new Promise((resolve) => {
    const done = (line) => {
      muted = false;
      if (secret) rl.output.write('\n');
      if (line === null) {
        console.error('\nEntrada encerrada antes do fim. Nada foi salvo.');
        process.exit(1);
      }
      resolve(line.trim());
    };
    if (queue.length) done(queue.shift());
    else if (closed) done(null);
    else waiter = done;
  });
}

console.info('\n⚔  Concurso Legacy — configuração do .env local');
console.info('   Enter mantém o valor atual · "-" apaga · segredos não aparecem na tela.\n');

const result = { ...current };
for (const f of FIELDS) {
  const has = Boolean(current[f.name]);
  const shown = has ? (f.secret ? ' [configurado]' : ` [${current[f.name]}]`) : '';
  for (;;) {
    const answer = await ask(`${f.label}${shown}: `, f.secret);
    let value = answer === '' ? (current[f.name] ?? '') : answer === '-' ? '' : answer;
    const check = f.validate(value, result);
    if (check === true || check === undefined) {
      if (value) result[f.name] = value;
      else delete result[f.name];
      break;
    }
    console.info(`   ✗ ${check}`);
    value = '';
  }
}
rl.close();

if (!result.AUTH_SECRET || result.AUTH_SECRET.length < 32) {
  result.AUTH_SECRET = randomBytes(48).toString('base64url');
  console.info('\n✓ AUTH_SECRET gerado automaticamente.');
}
if (!result.TURSO_DATABASE_URL && result.AUTH_DEV_EMAIL_LOG === undefined) result.AUTH_DEV_EMAIL_LOG = 'true';

const order = [
  'TURSO_DATABASE_URL',
  'TURSO_AUTH_TOKEN',
  'AUTH_SECRET',
  'APP_ORIGIN',
  'AUTH_DEV_EMAIL_LOG',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'YOUTUBE_API_KEY',
];
const keys = [...order.filter((k) => k in result), ...Object.keys(result).filter((k) => !order.includes(k))];
const body = [
  '# Gerado por npm run setup — NÃO versionar este arquivo.',
  ...keys.map((k) => `${k}=${result[k]}`),
  '',
].join('\n');
writeFileSync(FILE, body, { encoding: 'utf8', mode: 0o600 });

console.info(`✓ ${FILE} salvo com ${keys.length} variáveis (valores não exibidos).`);
if (result.TURSO_DATABASE_URL)
  console.info('  Próximo passo: npm run db:migrate   (aplica as migrações no Turso)');
console.info('  Reinicie o npm run dev para carregar as alterações.\n');
