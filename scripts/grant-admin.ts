/**
 * Concede ou revoga o papel de administrador (RBAC) para uma conta JÁ cadastrada.
 *   npm run admin:grant -- email@exemplo.com
 *   npm run admin:grant -- email@exemplo.com --revoke
 * Atua no banco de TURSO_DATABASE_URL (ou .data/dev.db em desenvolvimento).
 * Não existe rota HTTP para isso: a promoção exige acesso de operador ao banco.
 */
import { getDb } from '../server/db/client.js';
import { getEnv } from '../server/env.js';
import { runMigrations } from '../server/db/migrate.js';
import { AdminRoleError, setUserRole } from '../server/services/admin.js';

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'));
const role = args.includes('--revoke') ? 'user' : 'admin';
if (!email) {
  console.error('Uso: npm run admin:grant -- <email> [--revoke]');
  process.exit(1);
}
const env = getEnv();
const db = getDb();
if (env.databaseUrl.startsWith('file:')) await runMigrations(db);
try {
  const r = await setUserRole(db, email, role);
  console.info(
    r.previous === role
      ? `Conta já possuía o papel "${role}".`
      : `Papel alterado de "${r.previous}" para "${role}".`,
  );
} catch (e) {
  if (e instanceof AdminRoleError) {
    console.error(e.message);
    process.exit(1);
  }
  throw e;
}
