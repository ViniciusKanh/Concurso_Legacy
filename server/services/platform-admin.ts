/** Painel Admin › Plataforma: configurações + uso da IA de hoje e dos últimos 14 dias. */
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { aiUsage, users } from '../db/schema.js';
import { isEmailConfigured } from '../auth/email.js';
import { getPlatformSettings, num, displayDocument } from './platform.js';
import { getSecretStatus, getSecretValue } from './secrets-store.js';
import { countUsageToday, dayStartIso } from './ai-access.js';
import { todaySaoPaulo } from '../../shared/domain/age.js';
import type { AdminPlatformDto, PublicInfoDto } from '../../shared/api.js';
import { APP_VERSION } from '../version.js';

export async function getAdminPlatform(db: Db): Promise<AdminPlatformDto> {
  const s = await getPlatformSettings(db);
  const start = dayStartIso();
  const since14 = new Date(Date.parse(start) - 13 * 86400_000).toISOString();
  const [gemini, youtubePlatform, gmail, turnstile] = await Promise.all([
    countUsageToday(db, 'gemini'),
    countUsageToday(db, 'youtube', undefined, true),
    getSecretStatus(db, 'GMAIL_APP_PASSWORD'),
    getSecretStatus(db, 'TURNSTILE_SECRET_KEY'),
  ]);
  const geminiErrors = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(aiUsage)
        .where(
          and(eq(aiUsage.provider, 'gemini'), eq(aiUsage.status, 'error'), gte(aiUsage.createdAt, start)),
        )
    )[0]?.n ?? 0,
  );
  const usersToday = Number(
    (
      await db
        .select({ n: sql<number>`count(distinct ${aiUsage.userId})` })
        .from(aiUsage)
        .where(and(eq(aiUsage.provider, 'gemini'), gte(aiUsage.createdAt, start)))
    )[0]?.n ?? 0,
  );
  const byOperation = await db
    .select({
      operation: aiUsage.operation,
      calls: sql<number>`count(*)`,
      errors: sql<number>`sum(case when ${aiUsage.status} = 'error' then 1 else 0 end)`,
      inputTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${aiUsage.outputTokens}), 0)`,
    })
    .from(aiUsage)
    .where(gte(aiUsage.createdAt, start))
    .groupBy(aiUsage.operation)
    .orderBy(desc(sql`count(*)`));
  const topUsers = await db
    .select({ email: users.email, calls: sql<number>`count(*)` })
    .from(aiUsage)
    .innerJoin(users, eq(users.id, aiUsage.userId))
    .where(and(eq(aiUsage.provider, 'gemini'), gte(aiUsage.createdAt, start)))
    .groupBy(users.email)
    .orderBy(desc(sql`count(*)`))
    .limit(10);
  // Série diária no fuso de Brasília (UTC−3).
  const series = await db
    .select({
      day: sql<string>`substr(datetime(${aiUsage.createdAt}, '-3 hours'), 1, 10)`,
      calls: sql<number>`count(*)`,
      errors: sql<number>`sum(case when ${aiUsage.status} = 'error' then 1 else 0 end)`,
    })
    .from(aiUsage)
    .where(and(eq(aiUsage.provider, 'gemini'), gte(aiUsage.createdAt, since14)))
    .groupBy(sql`1`);
  const today = todaySaoPaulo();
  const last14Days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.parse(`${today}T12:00:00Z`) - (13 - i) * 86400_000).toISOString().slice(0, 10);
    const r = series.find((x) => x.day === d);
    return { date: d, calls: Number(r?.calls ?? 0), errors: Number(r?.errors ?? 0) };
  });
  return {
    settings: { ...s },
    emailConfigured: await isEmailConfigured(db),
    gmailPasswordSet: !!gmail.source && gmail.readable,
    turnstileSecretSet: !!turnstile.source && turnstile.readable,
    cronSecretSet: !!process.env.CRON_SECRET?.trim(),
    usage: {
      today: { gemini, geminiErrors, youtubePlatform, users: usersToday },
      limits: {
        global: num(s, 'ai.globalDailyLimit'),
        perUser: num(s, 'ai.userDailyLimit'),
        youtube: num(s, 'ai.youtubeDailyLimit'),
      },
      byOperation: byOperation.map((o) => ({
        operation: o.operation,
        calls: Number(o.calls),
        errors: Number(o.errors),
        inputTokens: Number(o.inputTokens),
        outputTokens: Number(o.outputTokens),
      })),
      topUsers: topUsers.map((u) => ({ email: u.email, calls: Number(u.calls) })),
      last14Days,
    },
  };
}

export async function getPublicInfo(db: Db): Promise<PublicInfoDto> {
  const s = await getPlatformSettings(db);
  const turnstileSecret = await getSecretValue(db, 'TURNSTILE_SECRET_KEY');
  return {
    version: APP_VERSION,
    maintenance: s['site.maintenance'] === 'true',
    maintenanceMessage: s['site.maintenanceMessage'],
    announcement: s['site.announcement'],
    emailEnabled: await isEmailConfigured(db),
    turnstileSiteKey:
      s['security.turnstileSiteKey'] && turnstileSecret ? s['security.turnstileSiteKey'] : null,
    aiEnabled: s['ai.enabled'] === 'true',
    controller: {
      name: s['legal.controllerName'] || null,
      document: displayDocument(s['legal.controllerDocument'], s['legal.showDocument']),
      contactEmail: s['legal.contactEmail'] || null,
      city: s['legal.city'] || null,
    },
    retentionEditalPdfDays: num(s, 'retention.editalPdfDays'),
  };
}

/** Cloudflare Turnstile: valida o token no servidor quando o CAPTCHA está ativado no painel. */
export async function verifyCaptcha(
  db: Db,
  token: string | undefined,
  ip: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const s = await getPlatformSettings(db);
  const secret = await getSecretValue(db, 'TURNSTILE_SECRET_KEY');
  if (!s['security.turnstileSiteKey'] || !secret) return true; // CAPTCHA desativado
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: token, remoteip: ip });
    const r = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    });
    const j = (await r.json()) as { success?: boolean };
    return j.success === true;
  } catch {
    // Falha do provedor não bloqueia o cadastro (há rate limit por IP).
    return true;
  }
}
