import { ageOn, MIN_AGE, todaySaoPaulo } from '../../shared/domain/age.js';
import { and, eq, gt, lt } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { profiles, sessions, users } from '../db/schema.js';
import { addSeconds, hashToken, newId, newToken, nowIso } from '../security/crypto.js';
import type { SessionUser } from '../../shared/api.js';

/**
 * "Manter conectado": sessão deslizante de 400 dias (limite máximo de cookie aceito pelos navegadores),
 * renovada a cada dia de uso — na prática, fica conectado enquanto usar o app e até clicar em "Sair".
 * Sessão comum: 12 horas (cookie de sessão do navegador).
 */
export const PERSISTENT_TTL_S = 60 * 60 * 24 * 400;
export const BROWSER_TTL_S = 60 * 60 * 12;
/** Intervalo mínimo entre renovações da sessão persistente (evita escrita no banco a cada requisição). */
export const RENEW_EVERY_S = 60 * 60 * 24;

export async function createSession(
  db: Db,
  userId: string,
  persistent: boolean,
): Promise<{ token: string; maxAge: number | null }> {
  const token = newToken();
  const now = new Date();
  const ttl = persistent ? PERSISTENT_TTL_S : BROWSER_TTL_S;
  await db.insert(sessions).values({
    id: newId(),
    tokenHash: hashToken(token),
    userId,
    persistent,
    expiresAt: addSeconds(now, ttl).toISOString(),
    lastSeenAt: now.toISOString(),
  });
  return { token, maxAge: persistent ? ttl : null };
}

export interface ResolvedSession {
  sessionId: string;
  user: SessionUser;
  /** Novo Max-Age quando a sessão persistente foi renovada (sliding expiration). */
  renewedMaxAge: number | null;
  token: string;
}

export async function resolveSession(db: Db, token: string | undefined): Promise<ResolvedSession | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  const now = new Date();
  const rows = await db
    .select({
      sessionId: sessions.id,
      persistent: sessions.persistent,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      userId: users.id,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
      birthDate: users.birthDate,
      role: users.role,
      displayName: profiles.displayName,
      onboardingCompletedAt: profiles.onboardingCompletedAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now.toISOString())))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  let renewedMaxAge: number | null = null;
  const remaining = (new Date(row.expiresAt).getTime() - now.getTime()) / 1000;
  const ttl = row.persistent ? PERSISTENT_TTL_S : BROWSER_TTL_S;
  const renewThreshold = row.persistent ? ttl - RENEW_EVERY_S : ttl / 2;
  if (remaining < renewThreshold) {
    await db
      .update(sessions)
      .set({ expiresAt: addSeconds(now, ttl).toISOString(), lastSeenAt: now.toISOString() })
      .where(eq(sessions.id, row.sessionId));
    if (row.persistent) renewedMaxAge = ttl;
  } else if (now.getTime() - Date.parse(row.lastSeenAt) > 5 * 60_000) {
    // Atividade recente (status "online" da equipe de suporte): no máximo 1 escrita a cada 5 min por sessão.
    await db.update(sessions).set({ lastSeenAt: now.toISOString() }).where(eq(sessions.id, row.sessionId));
  }
  return {
    sessionId: row.sessionId,
    token,
    renewedMaxAge,
    user: {
      id: row.userId,
      email: row.email,
      emailVerified: row.emailVerifiedAt !== null,
      role: row.role,
      displayName: row.displayName ?? '',
      onboardingCompleted: row.onboardingCompletedAt !== null,
      // 'pending' = conta anterior ao controle de idade; 'minor' = menor de 18 (acesso bloqueado).
      age: !row.birthDate ? 'pending' : ageOn(row.birthDate, todaySaoPaulo()) >= MIN_AGE ? 'adult' : 'minor',
    },
  };
}

export async function revokeSession(db: Db, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export async function revokeAllSessions(db: Db, userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

export async function purgeExpiredSessions(db: Db): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, nowIso()));
}
