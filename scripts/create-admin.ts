/**
 * Cria a conta do administrador diretamente no banco configurado (.env → Turso ou banco local).
 *   npm run admin:create -- email@exemplo.com
 * Pede nome e senha (oculta), cria usuário e perfil, marca o e-mail como verificado pelo operador
 * e concede o papel admin. Se a conta já existir, apenas garante o papel admin.
 */
import { count, eq } from 'drizzle-orm';
import { getDb } from '../server/db/client.js';
import { getEnv } from '../server/env.js';
import { runMigrations } from '../server/db/migrate.js';
import { users } from '../server/db/schema.js';
import { signup } from '../server/auth/service.js';
import { setUserRole } from '../server/services/admin.js';
import { audit } from '../server/services/audit.js';
import { nowIso } from '../server/security/crypto.js';
import { isPasswordValid, passwordChecks } from '../shared/domain/password.js';
import { emailSchema } from '../shared/schemas/common.js';
import { birthDateSchema } from '../shared/schemas/auth.js';
import { ask, askHidden, closePrompt } from './lib/prompt.js';

const raw = process.argv.slice(2).find((a) => !a.startsWith('--'));
const parsed = emailSchema.safeParse(raw ?? '');
if (!parsed.success) {
  console.error('Uso: npm run admin:create -- <email>');
  process.exit(1);
}
const email = parsed.data;
const env = getEnv();
const db = getDb();
if (env.databaseUrl.startsWith('file:')) await runMigrations(db);
const target = env.databaseUrl.startsWith('file:') ? 'banco local' : 'Turso remoto';

const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
if (existing[0]) {
  closePrompt();
  const r = await setUserRole(db, email, 'admin');
  console.info(`Conta já existia em ${target}. Papel: ${r.previous} → admin.`);
  process.exit(0);
}

const name = (await ask('Nome do herói: ')).trim();
if (name.length < 2 || name.length > 60) {
  console.error('O nome deve ter entre 2 e 60 caracteres. Nada foi criado.');
  process.exit(1);
}
const rawBirth = (await ask('Data de nascimento (DD/MM/AAAA): ')).trim();
const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(rawBirth);
const birth = birthDateSchema.safeParse(br ? `${br[3]}-${br[2]}-${br[1]}` : rawBirth);
if (!birth.success) {
  console.error(birth.error.issues[0]?.message ?? 'Data inválida. Nada foi criado.');
  process.exit(1);
}
const pw = await askHidden('Senha: ');
const confirm = await askHidden('Confirme a senha: ');
closePrompt();
if (pw !== confirm) {
  console.error('As senhas não coincidem. Nada foi criado.');
  process.exit(1);
}
if (!isPasswordValid(pw)) {
  console.error('A senha não atende aos requisitos:');
  for (const c of passwordChecks(pw)) if (!c.ok) console.error(`  - ${c.label}`);
  process.exit(1);
}

const { userId } = await signup(
  db,
  { name, email, password: pw, birthDate: birth.data },
  env.APP_ORIGIN ?? 'http://localhost:5173',
);
await db.update(users).set({ emailVerifiedAt: nowIso(), updatedAt: nowIso() }).where(eq(users.id, userId));
await setUserRole(db, email, 'admin');
await audit(db, {
  actorId: null,
  action: 'admin.account_created_cli',
  resourceType: 'user',
  resourceId: userId,
});

const admins = await db.select({ n: count() }).from(users).where(eq(users.role, 'admin'));
console.info(`Conta de administrador criada em ${target}. Administradores no banco: ${admins[0]?.n ?? 1}.`);
console.info('Entre em /login com o e-mail e a senha informados.');
