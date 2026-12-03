import { and, count, desc, eq, gt, isNotNull } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { auditEvents, contests, profiles, sessions, users } from '../db/schema.js';
import { nowIso } from '../security/crypto.js';
import { audit } from './audit.js';
import type { AdminOverviewDto } from '../../shared/api.js';

export class AdminRoleError extends Error {}

/** Define o papel de um usuário existente. Uso exclusivo do operador (script CLI), nunca exposto por HTTP. */
export async function setUserRole(
  db: Db,
  email: string,
  role: 'user' | 'admin',
): Promise<{ userId: string; previous: string }> {
  const normalized = email.trim().toLowerCase();
  const rows = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1);
  const user = rows[0];
  if (!user) throw new AdminRoleError(`Nenhuma conta com o e-mail informado. Cadastre-se no app primeiro.`);
  if (user.role !== role) {
    await db.update(users).set({ role, updatedAt: nowIso() }).where(eq(users.id, user.id));
    await audit(db, {
      actorId: null,
      action: role === 'admin' ? 'admin.role_granted' : 'admin.role_revoked',
      resourceType: 'user',
      resourceId: user.id,
      metadata: { via: 'cli' },
    });
  }
  return { userId: user.id, previous: user.role };
}

export async function getAdminOverview(db: Db): Promise<AdminOverviewDto> {
  const one = async (q: Promise<Array<{ n: number }>>) => Number((await q)[0]?.n ?? 0);
  const [usersN, adminsN, sessionsN, contestsN, onboardedN] = await Promise.all([
    one(db.select({ n: count() }).from(users)),
    one(db.select({ n: count() }).from(users).where(eq(users.role, 'admin'))),
    one(db.select({ n: count() }).from(sessions).where(gt(sessions.expiresAt, nowIso()))),
    one(db.select({ n: count() }).from(contests).where(eq(contests.status, 'active'))),
    one(
      db
        .select({ n: count() })
        .from(profiles)
        .where(and(isNotNull(profiles.onboardingCompletedAt))),
    ),
  ]);
  const recentActivity = await db
    .select({
      action: auditEvents.action,
      resourceType: auditEvents.resourceType,
      createdAt: auditEvents.createdAt,
    })
    .from(auditEvents)
    .orderBy(desc(auditEvents.createdAt))
    .limit(25);
  return {
    generatedAt: nowIso(),
    database: 'ok',
    counts: {
      users: usersN,
      admins: adminsN,
      activeSessions: sessionsN,
      contests: contestsN,
      onboardingCompleted: onboardedN,
    },
    recentActivity,
  };
}
