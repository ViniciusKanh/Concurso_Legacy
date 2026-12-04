import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { authTokens, profiles, users } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { addSeconds, hashToken, newId, newToken, nowIso } from '../security/crypto.js';
import { audit } from '../services/audit.js';
import { sendEmail } from './email.js';
import { getDummyHash, hashPassword, needsRehash, verifyPassword } from './password.js';
import { createSession, revokeAllSessions } from './session.js';
import { DEFAULT_PREFERENCES } from '../../shared/schemas/profile.js';

const RESET_TTL_S = 60 * 60; // 1 hora
const VERIFY_TTL_S = 60 * 60 * 48; // 48 horas

export async function signup(
  db: Db,
  input: { name: string; email: string; password: string; birthDate: string },
  origin: string,
) {
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing.length > 0) {
    throw new HttpError(409, 'email_taken', 'Este e-mail já possui uma conta. Entre ou recupere sua senha.', {
      email: 'E-mail já cadastrado.',
    });
  }
  const userId = newId();
  const now = nowIso();
  const passwordHash = await hashPassword(input.password);
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(users)
        .values({ id: userId, email: input.email, passwordHash, birthDate: input.birthDate, updatedAt: now });
      await tx.insert(profiles).values({
        userId,
        displayName: input.name,
        preferencesJson: JSON.stringify(DEFAULT_PREFERENCES),
        updatedAt: now,
      });
    });
  } catch (err) {
    // Corrida entre dois cadastros com o mesmo e-mail: a restrição UNIQUE decide.
    if (
      err instanceof Error &&
      /UNIQUE/i.test(`${err.message} ${String((err as { cause?: unknown }).cause ?? '')}`)
    ) {
      throw new HttpError(
        409,
        'email_taken',
        'Este e-mail já possui uma conta. Entre ou recupere sua senha.',
        {
          email: 'E-mail já cadastrado.',
        },
      );
    }
    throw err;
  }
  await audit(db, { actorId: userId, action: 'auth.signup', resourceType: 'user', resourceId: userId });
  await issueVerification(db, userId, input.email, origin);
  return { userId };
}

export async function login(db: Db, input: { email: string; password: string; remember: boolean }) {
  const rows = await db.select().from(users).where(eq(users.email, input.email)).limit(1);
  const user = rows[0];
  const valid = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !valid) {
    if (user)
      await audit(db, {
        actorId: user.id,
        action: 'auth.login_failed',
        resourceType: 'user',
        resourceId: user.id,
      });
    throw new HttpError(401, 'invalid_credentials', 'E-mail ou senha incorretos.');
  }
  if (needsRehash(user.passwordHash)) {
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(input.password), updatedAt: nowIso() })
      .where(eq(users.id, user.id));
  }
  const session = await createSession(db, user.id, input.remember);
  await audit(db, {
    actorId: user.id,
    action: 'auth.login',
    resourceType: 'user',
    resourceId: user.id,
    metadata: { remember: input.remember },
  });
  return { userId: user.id, ...session };
}

async function issueToken(
  db: Db,
  userId: string,
  kind: 'password_reset' | 'email_verify',
  ttl: number,
): Promise<string> {
  const token = newToken();
  await db.transaction(async (tx) => {
    // Invalida tokens anteriores do mesmo tipo ainda não usados.
    await tx
      .update(authTokens)
      .set({ usedAt: nowIso() })
      .where(and(eq(authTokens.userId, userId), eq(authTokens.kind, kind), isNull(authTokens.usedAt)));
    await tx.insert(authTokens).values({
      id: newId(),
      userId,
      kind,
      tokenHash: hashToken(token),
      expiresAt: addSeconds(new Date(), ttl).toISOString(),
    });
  });
  return token;
}

export async function issueVerification(
  db: Db,
  userId: string,
  email: string,
  origin: string,
): Promise<{ delivered: boolean }> {
  const token = await issueToken(db, userId, 'email_verify', VERIFY_TTL_S);
  return sendEmail(db, {
    to: email,
    kind: 'verify',
    subject: 'Confirme seu e-mail — Concurso Legacy',
    link: `${origin}/verificar?token=${token}`,
  });
}

/** Sempre responde da mesma forma, exista ou não a conta (evita enumeração). */
export async function requestPasswordReset(db: Db, email: string, origin: string): Promise<void> {
  const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user) return;
  const token = await issueToken(db, user.id, 'password_reset', RESET_TTL_S);
  await sendEmail(db, {
    to: email,
    kind: 'reset',
    subject: 'Recuperação de senha — Concurso Legacy',
    link: `${origin}/recuperar?token=${token}`,
  });
  await audit(db, {
    actorId: user.id,
    action: 'auth.password_reset_requested',
    resourceType: 'user',
    resourceId: user.id,
  });
}

async function consumeToken(db: Db, token: string, kind: 'password_reset' | 'email_verify'): Promise<string> {
  const now = nowIso();
  const rows = await db
    .update(authTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.kind, kind),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .returning({ userId: authTokens.userId });
  const row = rows[0];
  if (!row) throw new HttpError(400, 'invalid_token', 'Link inválido ou expirado. Solicite um novo.');
  return row.userId;
}

export async function resetPassword(db: Db, token: string, password: string): Promise<void> {
  const userId = await consumeToken(db, token, 'password_reset');
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password), updatedAt: nowIso() })
    .where(eq(users.id, userId));
  await revokeAllSessions(db, userId);
  await audit(db, {
    actorId: userId,
    action: 'auth.password_reset',
    resourceType: 'user',
    resourceId: userId,
  });
}

export async function verifyEmail(db: Db, token: string): Promise<void> {
  const userId = await consumeToken(db, token, 'email_verify');
  await db.update(users).set({ emailVerifiedAt: nowIso(), updatedAt: nowIso() }).where(eq(users.id, userId));
  await audit(db, {
    actorId: userId,
    action: 'auth.email_verified',
    resourceType: 'user',
    resourceId: userId,
  });
}

/** Contas criadas antes do controle de idade informam a data no próximo acesso. */
export async function setBirthDate(db: Db, userId: string, birthDate: string): Promise<void> {
  const rows = await db.select({ b: users.birthDate }).from(users).where(eq(users.id, userId)).limit(1);
  if (rows[0]?.b) throw new HttpError(409, 'birth_date_set', 'A data de nascimento já foi informada.');
  await db.update(users).set({ birthDate, updatedAt: nowIso() }).where(eq(users.id, userId));
  await audit(db, {
    actorId: userId,
    action: 'auth.birth_date_set',
    resourceType: 'user',
    resourceId: userId,
  });
}

export async function assertPassword(db: Db, userId: string, password: string): Promise<void> {
  const rows = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  if (!rows[0] || !(await verifyPassword(password, rows[0].hash))) {
    throw new HttpError(403, 'invalid_password', 'Senha incorreta.', { password: 'Senha incorreta.' });
  }
}
