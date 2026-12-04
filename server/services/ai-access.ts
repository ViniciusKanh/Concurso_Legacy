/**
 * Acesso à IA por usuário (D019):
 * - cada usuário usa a PRÓPRIA chave Gemini (cifrada em user_secrets); só administradores podem usar a da plataforma;
 * - exige maior de 18 anos e e-mail confirmado (quando o envio de e-mail está configurado ou em produção);
 * - respeita o interruptor da IA, o modo manutenção e os tetos diários (global e por usuário) do Painel Admin.
 */
import { and, eq, gte, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { aiUsage, userSecrets, users } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { getEnv } from '../env.js';
import { decryptSecret, encryptSecret } from '../security/secrets.js';
import { nowIso } from '../security/crypto.js';
import { ageOn, MIN_AGE, todaySaoPaulo } from '../../shared/domain/age.js';
import { getPlatformSettings, num, type PlatformSettings } from './platform.js';
import { getSecretValue } from './secrets-store.js';
import { isEmailConfigured } from '../auth/email.js';
import { audit } from './audit.js';

export type UserSecretName = 'GEMINI_API_KEY' | 'YOUTUBE_API_KEY';

export async function setUserSecret(
  db: Db,
  userId: string,
  name: UserSecretName,
  value: string,
  testOk: boolean | null,
) {
  const enc = encryptSecret(value);
  const row = {
    ...enc,
    last4: value.slice(-4),
    lastTestOk: testOk,
    lastTestAt: testOk === null ? null : nowIso(),
    updatedAt: nowIso(),
  };
  await db
    .insert(userSecrets)
    .values({ userId, name, ...row })
    .onConflictDoUpdate({ target: [userSecrets.userId, userSecrets.name], set: row });
  await audit(db, {
    actorId: userId,
    action: 'user_secret.updated',
    resourceType: 'user_secret',
    resourceId: name,
  });
}

export async function deleteUserSecret(db: Db, userId: string, name: UserSecretName) {
  await db.delete(userSecrets).where(and(eq(userSecrets.userId, userId), eq(userSecrets.name, name)));
  await audit(db, {
    actorId: userId,
    action: 'user_secret.removed',
    resourceType: 'user_secret',
    resourceId: name,
  });
}

export async function getUserSecretValue(
  db: Db,
  userId: string,
  name: UserSecretName,
): Promise<string | null> {
  const r = (
    await db
      .select()
      .from(userSecrets)
      .where(and(eq(userSecrets.userId, userId), eq(userSecrets.name, name)))
      .limit(1)
  )[0];
  return r ? decryptSecret(r) : null;
}

export interface UserKeyStatus {
  id: 'gemini' | 'youtube';
  configured: boolean;
  last4: string | null;
  lastTestOk: boolean | null;
  lastTestAt: string | null;
  updatedAt: string | null;
}

export async function getUserKeys(db: Db, userId: string): Promise<UserKeyStatus[]> {
  const rows = await db.select().from(userSecrets).where(eq(userSecrets.userId, userId));
  return (['GEMINI_API_KEY', 'YOUTUBE_API_KEY'] as const).map((name) => {
    const r = rows.find((x) => x.name === name);
    return {
      id: name === 'GEMINI_API_KEY' ? ('gemini' as const) : ('youtube' as const),
      configured: !!r,
      last4: r?.last4 ?? null,
      lastTestOk: r?.lastTestOk ?? null,
      lastTestAt: r?.lastTestAt ?? null,
      updatedAt: r?.updatedAt ?? null,
    };
  });
}

/** Início do dia civil de São Paulo em UTC (sem horário de verão desde 2019: UTC−3). */
export function dayStartIso(today = todaySaoPaulo()): string {
  return `${today}T03:00:00.000Z`;
}

export async function countUsageToday(
  db: Db,
  provider: 'gemini' | 'youtube',
  userId?: string,
  platformOnly = false,
): Promise<number> {
  const conds = [eq(aiUsage.provider, provider), gte(aiUsage.createdAt, dayStartIso())];
  if (userId) conds.push(eq(aiUsage.userId, userId));
  if (platformOnly) conds.push(eq(aiUsage.model, 'chave-plataforma'));
  const r = await db
    .select({ n: sql<number>`count(*)` })
    .from(aiUsage)
    .where(and(...conds));
  return Number(r[0]?.n ?? 0);
}

interface Who {
  id: string;
  role: 'user' | 'admin';
  emailVerifiedAt: string | null;
  birthDate: string | null;
}
async function who(db: Db, userId: string): Promise<Who> {
  const r = (
    await db
      .select({
        id: users.id,
        role: users.role,
        emailVerifiedAt: users.emailVerifiedAt,
        birthDate: users.birthDate,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
  )[0];
  if (!r) throw new HttpError(401, 'unauthorized', 'Sessão inválida.');
  return r;
}

/** Verificação de e-mail é exigida em produção/preview e sempre que o Gmail estiver configurado. */
export async function verificationRequired(db: Db): Promise<boolean> {
  return getEnv().isProductionLike || (await isEmailConfigured(db));
}

/** Barreiras comuns (interruptor, manutenção, idade, e-mail, tetos). Lança HttpError com mensagem clara. */
export async function assertAiAllowed(
  db: Db,
  userId: string,
  provider: 'gemini' | 'youtube' = 'gemini',
): Promise<{ user: Who; settings: PlatformSettings }> {
  const [u, s] = await Promise.all([who(db, userId), getPlatformSettings(db)]);
  const admin = u.role === 'admin';
  if (!admin && s['site.maintenance'] === 'true')
    throw new HttpError(
      503,
      'maintenance',
      s['site.maintenanceMessage'] || 'O reino está em manutenção. Volte em breve.',
    );
  if (s['ai.enabled'] !== 'true' && !admin)
    throw new HttpError(
      503,
      'ai_disabled',
      'A inteligência artificial está temporariamente desativada pelo administrador. Seu progresso e as aulas já geradas continuam disponíveis.',
    );
  if (!u.birthDate || ageOn(u.birthDate, todaySaoPaulo()) < MIN_AGE)
    throw new HttpError(
      403,
      'age_required',
      `Informe sua data de nascimento: a IA é liberada para maiores de ${MIN_AGE} anos.`,
    );
  if (!admin && !u.emailVerifiedAt && (await verificationRequired(db)))
    throw new HttpError(
      403,
      'email_unverified',
      'Confirme seu e-mail para usar a IA. Reenvie o link em Configurações › Conta.',
    );
  if (provider === 'gemini') {
    const g = num(s, 'ai.globalDailyLimit');
    if (g > 0 && (await countUsageToday(db, 'gemini')) >= g)
      throw new HttpError(
        429,
        'ai_budget_global',
        'O limite diário de uso da IA da plataforma foi atingido. Ele é renovado à meia-noite (horário de Brasília). Enquanto isso, aulas, questões e revisões já criadas continuam disponíveis.',
      );
    const per = num(s, 'ai.userDailyLimit');
    if (!admin && per > 0 && (await countUsageToday(db, 'gemini', userId)) >= per)
      throw new HttpError(
        429,
        'ai_budget_user',
        `Você atingiu o seu limite diário de ${per} usos da IA. Ele é renovado à meia-noite (horário de Brasília).`,
      );
  }
  return { user: u, settings: s };
}

/** Chave Gemini a usar: a do usuário; administradores podem cair na chave da plataforma. */
export async function resolveGeminiKey(db: Db, userId: string): Promise<string> {
  const { user } = await assertAiAllowed(db, userId, 'gemini');
  const own = await getUserSecretValue(db, userId, 'GEMINI_API_KEY');
  if (own) return own;
  if (user.role === 'admin') {
    const platform = await getSecretValue(db, 'GEMINI_API_KEY');
    if (platform) return platform;
  }
  throw new HttpError(
    409,
    'gemini_key_missing',
    'Cadastre sua chave gratuita da Gemini em Configurações › Minhas chaves de IA para usar as aulas, questões e o Oráculo.',
  );
}

/** Chave do YouTube: a do usuário (opcional) ou a da plataforma, limitada por dia. */
export async function resolveYouTubeKey(
  db: Db,
  userId: string,
): Promise<{ key: string; source: 'usuario' | 'plataforma' }> {
  const { settings } = await assertAiAllowed(db, userId, 'youtube');
  const own = await getUserSecretValue(db, userId, 'YOUTUBE_API_KEY');
  if (own) return { key: own, source: 'usuario' };
  const platform = await getSecretValue(db, 'YOUTUBE_API_KEY');
  if (!platform)
    throw new HttpError(
      409,
      'youtube_missing',
      'A busca de videoaulas não está configurada. A aula continua utilizável sem vídeos.',
    );
  const cap = num(settings, 'ai.youtubeDailyLimit');
  if (cap > 0 && (await countUsageToday(db, 'youtube', undefined, true)) >= cap)
    throw new HttpError(
      429,
      'youtube_budget',
      'A cota diária de buscas de videoaulas da plataforma acabou (renova à meia-noite). Cadastre sua própria chave do YouTube em Configurações para continuar buscando.',
    );
  return { key: platform, source: 'plataforma' };
}

/** Resumo para a tela do usuário: o que falta para usar a IA. */
export async function getAiReadiness(db: Db, userId: string) {
  const [u, keys, s] = await Promise.all([who(db, userId), getUserKeys(db, userId), getPlatformSettings(db)]);
  const gem = keys.find((k) => k.id === 'gemini')!;
  const needVerify = u.role !== 'admin' && !u.emailVerifiedAt && (await verificationRequired(db));
  const usedToday = await countUsageToday(db, 'gemini', userId);
  return {
    keys,
    hasGeminiKey: gem.configured || (u.role === 'admin' && !!(await getSecretValue(db, 'GEMINI_API_KEY'))),
    usingPlatformKey: !gem.configured && u.role === 'admin',
    emailVerificationPending: needVerify,
    aiEnabled: s['ai.enabled'] === 'true',
    usedToday,
    userDailyLimit: u.role === 'admin' ? 0 : num(s, 'ai.userDailyLimit'),
  };
}
