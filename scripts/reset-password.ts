/**
 * Redefine a senha de uma conta existente (operador com acesso ao banco).
 *   npm run user:password -- email@exemplo.com
 * A nova senha é digitada de forma oculta (não fica no histórico do terminal).
 * Encerra todas as sessões da conta e registra auditoria.
 */
import { askHidden, closePrompt } from './lib/prompt.js';
import { eq } from 'drizzle-orm';
import { getDb } from '../server/db/client.js';
import { getEnv } from '../server/env.js';
import { runMigrations } from '../server/db/migrate.js';
import { users } from '../server/db/schema.js';
import { hashPassword } from '../server/auth/password.js';
import { revokeAllSessions } from '../server/auth/session.js';
import { audit } from '../server/services/audit.js';
import { nowIso } from '../server/security/crypto.js';
import { isPasswordValid, passwordChecks } from '../shared/domain/password.js';

const email = process.argv
  .slice(2)
  .find((a) => !a.startsWith('--'))
  ?.trim()
  .toLowerCase();
if (!email) {
  console.error('Uso: npm run user:password -- <email>');
  process.exit(1);
}
const env = getEnv();
const db = getDb();
if (env.databaseUrl.startsWith('file:')) await runMigrations(db);

const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
const user = rows[0];
if (!user) {
  console.error('Nenhuma conta com esse e-mail neste banco. Crie a conta em /cadastro primeiro.');
  process.exit(1);
}

const pw = await askHidden('Nova senha: ');
const confirm = await askHidden('Confirme a nova senha: ');
closePrompt();
if (pw !== confirm) {
  console.error('As senhas não coincidem. Nada foi alterado.');
  process.exit(1);
}
if (!isPasswordValid(pw)) {
  console.error('A senha não atende aos requisitos:');
  for (const c of passwordChecks(pw)) if (!c.ok) console.error(`  - ${c.label}`);
  process.exit(1);
}

await db
  .update(users)
  .set({ passwordHash: await hashPassword(pw), updatedAt: nowIso() })
  .where(eq(users.id, user.id));
await revokeAllSessions(db, user.id);
await audit(db, {
  actorId: null,
  action: 'auth.password_reset_cli',
  resourceType: 'user',
  resourceId: user.id,
});
console.info(
  `Senha atualizada em ${env.databaseUrl.startsWith('file:') ? 'banco local' : 'Turso remoto'}. Sessões anteriores foram encerradas.`,
);
