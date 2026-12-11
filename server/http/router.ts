import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { z } from 'zod';
import { getDb, type Db } from '../db/client.js';
import { ConfigError, getEnv } from '../env.js';
import { assertSameOrigin, isSecureRequest } from '../security/csrf.js';
import { clientIp, consumeRateLimit } from '../security/rate-limit.js';
import { clearSessionCookie, parseCookies, serializeSessionCookie, SESSION_COOKIE } from './cookies.js';
import { HttpError, notFound, unauthorized, validationError } from './errors.js';
import { fail, ok, type RequestContext } from './response.js';
import { createSession, resolveSession, revokeSession, type ResolvedSession } from '../auth/session.js';
import * as auth from '../auth/service.js';
import * as profile from '../services/profile.js';
import * as contestsSvc from '../services/contests.js';
import * as account from '../services/account.js';
import { getDashboard } from '../services/dashboard.js';
import { getAdminOverview } from '../services/admin.js';
import { getSystemConfig, testDatabase, testGemini, testYouTube } from '../services/system-config.js';
import {
  deleteSecret,
  getSecretStatus,
  getSecretValue,
  isManagedSecret,
  MANAGED_SECRETS,
  setSecret,
} from '../services/secrets-store.js';
import {
  labGenerate,
  labListModels,
  labSetActiveModel,
  labAutoRole,
  labSetFallbackModel,
  labSetRoleModel,
  labYouTubeSearch,
} from '../services/lab.js';
import { getActiveGeminiModel, getFallbackGeminiModel } from '../services/settings.js';
import * as oracle from '../services/oracle.js';
import * as tutorsSvc from '../services/tutors.js';
import * as courseReuse from '../services/course-reuse.js';
import * as editaisSvc from '../services/editais.js';
import { getJourney, getObservatory } from '../services/journey.js';
import * as academia from '../services/academia.js';
import * as arena from '../services/arena.js';
import * as reviews from '../services/reviews.js';
import * as bancas from '../services/bancas.js';
import { getToday } from '../services/today.js';
import { APP_VERSION } from '../version.js';
import { nowIso } from '../security/crypto.js';
import * as aiAccess from '../services/ai-access.js';
import * as reportsSvc from '../services/reports.js';
import * as plansSvc from '../services/plans.js';
import * as monitoring from '../services/monitoring.js';
import { runDailyCleanup } from '../services/maintenance.js';
import { getAdminPlatform, getPublicInfo, testCaptcha, verifyCaptcha } from '../services/platform-admin.js';
import {
  getPlatformSettings,
  platformUpdateSchema,
  saveTestStatus,
  updatePlatformSettings,
  type TestStatus,
} from '../services/platform.js';
import { getEmailConfig, sendEmail } from '../auth/email.js';
import { listGenerativeModels } from '../ai/gemini.js';
import { validateYouTubeKey } from '../research/youtube.js';
import { birthDateUpdateSchema } from '../../shared/schemas/auth.js';
import { getSkills } from '../services/skills.js';
import * as provas from '../services/provas.js';
import { claimMission, getMissions, getWallet, listAchievements } from '../services/rewards.js';
import {
  answerSchema,
  generateLessonSchema,
  generatePracticeSchema,
  missionClaimSchema,
  practiceSchema,
  reviewGradeSchema,
  simuladoSchema,
  stepSchema,
} from '../../shared/schemas/academia.js';
import {
  EDITAL_CHUNK_BYTES,
  EDITAL_MAX_BYTES,
  editalApproveSchema,
  editalCreateSchema,
  editalLinkSchema,
} from '../../shared/schemas/edital.js';
import { z as zod } from 'zod';
import { oracleSendSchema } from '../../shared/schemas/oracle.js';
import {
  assignSchema,
  convokeSchema,
  duelAnswerSchema,
  tutorUpdateSchema,
} from '../../shared/schemas/tutor.js';
import {
  geminiConfigTestSchema,
  geminiTestSchema,
  secretValueSchema,
  setGeminiFallbackSchema,
  setGeminiModelSchema,
  youtubeSearchSchema,
} from '../../shared/schemas/admin.js';
import {
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  verifyEmailSchema,
} from '../../shared/schemas/auth.js';
import {
  availabilitySchema,
  avatarSchema,
  preferencesSchema,
  profileUpdateSchema,
} from '../../shared/schemas/profile.js';
import { contestCreateSchema } from '../../shared/schemas/contest.js';
import * as supportSvc from '../services/support.js';
import { appearanceSchema } from '../../shared/schemas/appearance.js';
import * as kbSvc from '../services/kb.js';
import { CHANGELOG } from '../../shared/domain/changelog.js';
const kbVoteSchema = zod.object({ helpful: zod.boolean() });
import { idSchema } from '../../shared/schemas/common.js';

const MAX_BODY_BYTES = 64 * 1024;

interface HandlerArgs {
  request: Request;
  ctx: RequestContext;
  db: Db;
  params: Record<string, string>;
  session: ResolvedSession | null;
  body: unknown;
  secure: boolean;
  origin: string;
}
type Handler = (a: HandlerArgs) => Promise<Response>;
interface Route {
  method: string;
  pattern: RegExp;
  keys: string[];
  auth: boolean;
  /** Corpo binário (ex.: imagem) com limite próprio, em vez de JSON. */
  rawMaxBytes?: number;
  /** Limite próprio para corpo JSON maior que o padrão (ex.: conferência do edital). */
  jsonMaxBytes?: number;
  handler: Handler;
}

const routes: Route[] = [];
function route(
  method: string,
  path: string,
  opts: { auth: boolean; rawMaxBytes?: number; jsonMaxBytes?: number },
  handler: Handler,
) {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' +
      path.replace(/:([a-zA-Z]+)/g, (_m, k: string) => {
        keys.push(k);
        return '([^/]+)';
      }) +
      '/?$',
  );
  routes.push({
    method,
    pattern,
    keys,
    auth: opts.auth,
    rawMaxBytes: opts.rawMaxBytes,
    jsonMaxBytes: opts.jsonMaxBytes,
    handler,
  });
}

function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (!r.success) throw validationError(r.error);
  return r.data;
}

function requireUser(s: ResolvedSession | null) {
  if (!s) throw unauthorized();
  return s.user;
}

/** RBAC: papel lido do banco a cada requisição (via sessão), nunca do cliente. */
function requireAdmin(s: ResolvedSession | null) {
  const user = requireUser(s);
  if (user.role !== 'admin') throw new HttpError(403, 'forbidden', 'Acesso restrito a administradores.');
  return user;
}

function paramId(params: Record<string, string>, key: string): string {
  const v = params[key];
  if (!v || !idSchema.safeParse(v).success) throw notFound();
  return v;
}

// ---------- Saúde ----------
route('GET', '/api/health', { auth: false }, async ({ ctx, db }) => {
  await db.run(sql`select 1`);
  return ok(ctx, { status: 'ok', database: 'ok', version: APP_VERSION });
});

// ---------- Autenticação ----------
route('GET', '/api/auth/session', { auth: false }, async ({ ctx, session }) =>
  ok(ctx, { user: session?.user ?? null }),
);

route('POST', '/api/auth/signup', { auth: false }, async ({ request, ctx, db, body, secure, origin }) => {
  await consumeRateLimit(db, `signup:ip:${clientIp(request)}`, 10, 3600);
  const input = parse(signupSchema, body);
  if (!(await verifyCaptcha(db, input.captchaToken, clientIp(request))))
    throw new HttpError(422, 'captcha_failed', 'Confirme que você não é um robô e tente de novo.', {
      captcha: 'Verificação anti-robô não concluída.',
    });
  const { userId } = await auth.signup(db, input, origin);
  const s = await createSession(db, userId, false);
  ctx.cookies.push(serializeSessionCookie(s.token, { secure, maxAgeSeconds: s.maxAge }));
  const resolved = await resolveSession(db, s.token);
  return ok(ctx, { user: resolved!.user }, 201);
});

route('POST', '/api/auth/login', { auth: false }, async ({ request, ctx, db, body, secure }) => {
  await consumeRateLimit(db, `login:ip:${clientIp(request)}`, 30, 900);
  const input = parse(loginSchema, body);
  await consumeRateLimit(db, `login:email:${input.email}`, 10, 900);
  const s = await auth.login(db, input);
  ctx.cookies.push(serializeSessionCookie(s.token, { secure, maxAgeSeconds: s.maxAge }));
  const resolved = await resolveSession(db, s.token);
  return ok(ctx, { user: resolved!.user });
});

route('POST', '/api/auth/logout', { auth: false }, async ({ ctx, db, session, secure }) => {
  if (session) await revokeSession(db, session.sessionId);
  ctx.cookies.push(clearSessionCookie(secure));
  return ok(ctx, { loggedOut: true });
});

route('POST', '/api/auth/password/forgot', { auth: false }, async ({ request, ctx, db, body, origin }) => {
  await consumeRateLimit(db, `forgot:ip:${clientIp(request)}`, 10, 3600);
  const { email } = parse(forgotPasswordSchema, body);
  await consumeRateLimit(db, `forgot:email:${email}`, 3, 3600);
  await auth.requestPasswordReset(db, email, origin);
  return ok(ctx, { accepted: true }, 202);
});

route('POST', '/api/auth/password/reset', { auth: false }, async ({ request, ctx, db, body }) => {
  await consumeRateLimit(db, `reset:ip:${clientIp(request)}`, 20, 3600);
  const input = parse(resetPasswordSchema, body);
  await auth.resetPassword(db, input.token, input.password);
  return ok(ctx, { reset: true });
});

route('POST', '/api/auth/email/verify', { auth: false }, async ({ request, ctx, db, body }) => {
  await consumeRateLimit(db, `verify:ip:${clientIp(request)}`, 20, 3600);
  const { token } = parse(verifyEmailSchema, body);
  await auth.verifyEmail(db, token);
  return ok(ctx, { verified: true });
});

route('POST', '/api/auth/email/resend', { auth: true }, async ({ ctx, db, session, origin }) => {
  const user = requireUser(session);
  if (user.emailVerified) return ok(ctx, { delivered: false, alreadyVerified: true });
  await consumeRateLimit(db, `resend:user:${user.id}`, 3, 3600);
  const r = await auth.issueVerification(db, user.id, user.email, origin);
  return ok(ctx, { delivered: r.delivered, alreadyVerified: false });
});

route('PUT', '/api/auth/birth-date', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await auth.setBirthDate(db, user.id, parse(birthDateUpdateSchema, body).birthDate);
  return ok(ctx, { saved: true });
});

// ---------- Informações públicas (status, política, manutenção) ----------
route('GET', '/api/public/info', { auth: false }, async ({ ctx, db }) => ok(ctx, await getPublicInfo(db)));

// ---------- Erros do navegador (monitoramento) ----------
const clientErrorSchema = zod.object({
  message: zod.string().max(500),
  route: zod.string().max(300),
  code: zod.string().max(80).optional(),
});
route('POST', '/api/telemetry/error', { auth: false }, async ({ request, ctx, db, body }) => {
  await consumeRateLimit(db, `telemetry:${clientIp(request)}`, 20, 3600);
  const e = parse(clientErrorSchema, body);
  await monitoring.recordError(db, {
    source: 'client',
    route: e.route,
    code: e.code ?? 'client_error',
    message: e.message,
  });
  return ok(ctx, { recorded: true }, 202);
});

// ---------- Rotina diária (Vercel Cron) ----------
route('GET', '/api/cron/daily', { auth: false }, async ({ request, ctx, db }) => {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`)
    throw new HttpError(401, 'unauthorized', 'Não autorizado.');
  return ok(ctx, await runDailyCleanup(db));
});

// ---------- Minhas chaves de IA (cada usuário usa a sua) ----------
const userKeyName = (v: string | undefined) => {
  if (v === 'gemini') return 'GEMINI_API_KEY' as const;
  if (v === 'youtube') return 'YOUTUBE_API_KEY' as const;
  throw notFound('Chave desconhecida.');
};
async function testUserKey(name: 'GEMINI_API_KEY' | 'YOUTUBE_API_KEY', value: string) {
  try {
    if (name === 'GEMINI_API_KEY') {
      const models = await listGenerativeModels(value, fetch);
      return {
        ok: models.length > 0,
        message: models.length
          ? `Chave válida: ${models.length} modelos disponíveis.`
          : 'A chave não tem modelos disponíveis.',
      };
    }
    await validateYouTubeKey(value, fetch);
    return { ok: true, message: 'Chave do YouTube válida.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message.slice(0, 300) : 'Chave recusada.' };
  }
}
route('GET', '/api/me/ai', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await aiAccess.getAiReadiness(db, requireUser(session).id)),
);
route('PUT', '/api/me/keys/:name', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const user = requireUser(session);
  const name = userKeyName(params.name);
  await consumeRateLimit(db, `user-key:${user.id}`, 15, 3600);
  const { value } = parse(secretValueSchema, body);
  const t = await testUserKey(name, value);
  if (!t.ok) throw new HttpError(422, 'key_invalid', t.message, { value: t.message });
  await aiAccess.setUserSecret(db, user.id, name, value, true);
  return ok(ctx, { ...(await aiAccess.getAiReadiness(db, user.id)), test: t });
});
route('POST', '/api/me/keys/:name/test', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  const name = userKeyName(params.name);
  await consumeRateLimit(db, `user-key:${user.id}`, 15, 3600);
  const value = await aiAccess.getUserSecretValue(db, user.id, name);
  if (!value) throw notFound('Nenhuma chave cadastrada.');
  const t = await testUserKey(name, value);
  await aiAccess.setUserSecret(db, user.id, name, value, t.ok);
  return ok(ctx, { ...(await aiAccess.getAiReadiness(db, user.id)), test: t });
});
route('DELETE', '/api/me/keys/:name', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  await aiAccess.deleteUserSecret(db, user.id, userKeyName(params.name));
  return ok(ctx, await aiAccess.getAiReadiness(db, user.id));
});

// ---------- Reportar erro (aulas e questões) ----------
route('POST', '/api/reports', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `report:${user.id}`, 10, 600);
  return ok(ctx, await reportsSvc.createReport(db, user.id, parse(reportsSvc.reportSchema, body)), 201);
});
route('GET', '/api/reports', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await reportsSvc.listMyReports(db, requireUser(session).id)),
);

// ---------- Plano de estudos versionado ----------
route('GET', '/api/plans', { auth: true }, async ({ ctx, db, session, request }) => {
  const m = new URL(request.url).searchParams.get('mode');
  const mode = m === 'edital' || m === 'incidencia' || m === 'adaptativo' ? m : 'adaptativo';
  return ok(ctx, await plansSvc.getPlans(db, requireUser(session).id, mode));
});
route('POST', '/api/plans/approve', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `plan-approve:${user.id}`, 20, 3600);
  return ok(ctx, await plansSvc.approvePlan(db, user.id, parse(plansSvc.approvePlanSchema, body)));
});

// ---------- Perfil e onboarding ----------
route('GET', '/api/profile', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await profile.getProfile(db, requireUser(session).id)),
);
route('PATCH', '/api/profile', { auth: true }, async ({ ctx, db, session, body }) =>
  ok(ctx, await profile.updateProfile(db, requireUser(session).id, parse(profileUpdateSchema, body))),
);
route('PUT', '/api/profile/availability', { auth: true }, async ({ ctx, db, session, body }) =>
  ok(ctx, await profile.setAvailability(db, requireUser(session).id, parse(availabilitySchema, body))),
);
route('PUT', '/api/profile/avatar', { auth: true }, async ({ ctx, db, session, body }) =>
  ok(ctx, await profile.setAvatar(db, requireUser(session).id, parse(avatarSchema, body))),
);
route('PATCH', '/api/profile/appearance', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const a = parse(appearanceSchema, body);
  await consumeRateLimit(db, `appearance:${user.id}`, 60, 600);
  return ok(ctx, await profile.setAppearance(db, user.id, a));
});
route('PUT', '/api/profile/preferences', { auth: true }, async ({ ctx, db, session, body }) =>
  ok(ctx, await profile.setPreferences(db, requireUser(session).id, parse(preferencesSchema, body))),
);
route(
  'PUT',
  '/api/profile/photo',
  { auth: true, rawMaxBytes: profile.PHOTO_MAX_BYTES },
  async ({ request, ctx, db, session, body }) => {
    const user = requireUser(session);
    await consumeRateLimit(db, `photo:${user.id}`, 20, 3600);
    return ok(
      ctx,
      await profile.setPhoto(db, user.id, body as Uint8Array, request.headers.get('content-type') ?? ''),
    );
  },
);
route('DELETE', '/api/profile/photo', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await profile.deletePhoto(db, requireUser(session).id)),
);
// Foto servida somente ao próprio dono (sessão), sem cache compartilhado.
route('GET', '/api/profile/photo', { auth: true }, async ({ request, ctx, db, session }) => {
  const photo = await profile.getPhoto(db, requireUser(session).id);
  if (!photo) throw notFound('Sem foto de perfil.');
  const etag = `"${photo.updatedAt}"`;
  const headers = new Headers({
    'content-type': photo.mime,
    'cache-control': 'private, max-age=0, must-revalidate',
    etag,
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'",
    'x-request-id': ctx.requestId,
  });
  for (const c of ctx.cookies) headers.append('set-cookie', c);
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  return new Response(new Uint8Array(photo.data), { status: 200, headers });
});
route('POST', '/api/onboarding/complete', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await profile.completeOnboarding(db, requireUser(session).id)),
);

// ---------- Central da Jornada ----------
route('GET', '/api/dashboard', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await getDashboard(db, requireUser(session).id)),
);

// ---------- Concursos ----------
route('GET', '/api/contests', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await contestsSvc.listContests(db, requireUser(session).id)),
);
route('POST', '/api/contests', { auth: true }, async ({ ctx, db, session, body }) =>
  ok(
    ctx,
    await contestsSvc.createContest(db, requireUser(session).id, parse(contestCreateSchema, body)),
    201,
  ),
);
route('POST', '/api/contests/positions/:id/primary', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await contestsSvc.setPrimaryPosition(db, requireUser(session).id, paramId(params, 'id'))),
);
route('POST', '/api/contests/:id/archive', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await contestsSvc.archiveContest(db, requireUser(session).id, paramId(params, 'id'))),
);

// ---------- Conta e privacidade ----------
route('GET', '/api/account/export', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await account.exportAccount(db, requireUser(session).id)),
);
route('DELETE', '/api/account', { auth: true }, async ({ request, ctx, db, session, body, secure }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `delete:ip:${clientIp(request)}`, 5, 3600);
  const input = parse(deleteAccountSchema, body);
  await auth.assertPassword(db, user.id, input.password);
  await account.deleteAccount(db, user.id);
  ctx.cookies.push(clearSessionCookie(secure));
  return ok(ctx, { deleted: true });
});

// ---------- Administração (T80, mínimo) ----------
route('GET', '/api/admin/overview', { auth: true }, async ({ ctx, db, session }) => {
  requireAdmin(session);
  return ok(ctx, await getAdminOverview(db));
});

// Plataforma: IA (tetos, interruptor), manutenção, e-mail (Gmail), controlador (LGPD), retenção, CAPTCHA.
route('GET', '/api/admin/platform', { auth: true }, async ({ ctx, db, session }) => {
  requireAdmin(session);
  return ok(ctx, await getAdminPlatform(db));
});
route('PUT', '/api/admin/platform', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  await updatePlatformSettings(db, admin.id, parse(platformUpdateSchema, body));
  return ok(ctx, await getAdminPlatform(db));
});
const emailTestSchema = zod
  .object({ to: zod.string().trim().toLowerCase().email().max(200).optional() })
  .default({});
route('POST', '/api/admin/email/test', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  await consumeRateLimit(db, `email-test:${admin.id}`, 10, 600);
  const to = parse(emailTestSchema, body ?? {}).to ?? admin.email;
  const cfg = await getEmailConfig(db);
  const missing = [
    !cfg.user && 'o endereço Gmail (salve as configurações)',
    !cfg.pass && 'a senha de app',
  ].filter(Boolean);
  const result: TestStatus = missing.length
    ? { ok: false, at: nowIso(), message: `Falta configurar ${missing.join(' e ')}.` }
    : await (async () => {
        const r = await sendEmail(db, {
          to,
          kind: 'test',
          subject: 'Teste de envio — Concurso Legacy',
          text: 'Se você recebeu esta mensagem, o envio pelo Gmail está funcionando: a confirmação de e-mail e a redefinição de senha já podem ser usadas.',
        });
        return r.delivered
          ? {
              ok: true,
              at: nowIso(),
              message: `E-mail enviado de ${cfg.user} para ${to}. Confira a caixa de entrada (e o spam).`,
            }
          : {
              ok: false,
              at: nowIso(),
              message: r.error ?? 'Falha no envio.',
              detail: `Remetente: ${cfg.user}`,
            };
      })();
  await saveTestStatus(db, 'status.emailTest', result, admin.id);
  return ok(ctx, result);
});
const captchaTestSchema = zod.object({ token: zod.string().min(10).max(4096) });
route('POST', '/api/admin/captcha/test', { auth: true }, async ({ request, ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  await consumeRateLimit(db, `captcha-test:${admin.id}`, 20, 600);
  const r = await testCaptcha(db, parse(captchaTestSchema, body).token, clientIp(request));
  const result: TestStatus = { ...r, at: nowIso() };
  await saveTestStatus(db, 'status.captchaTest', result, admin.id);
  return ok(ctx, result);
});
route('POST', '/api/admin/cleanup', { auth: true }, async ({ ctx, db, session }) => {
  const admin = requireAdmin(session);
  await consumeRateLimit(db, `cleanup:${admin.id}`, 5, 3600);
  return ok(ctx, await runDailyCleanup(db));
});
route('GET', '/api/admin/reports', { auth: true }, async ({ ctx, db, session, request }) => {
  requireAdmin(session);
  const st = new URL(request.url).searchParams.get('status') ?? undefined;
  return ok(
    ctx,
    await reportsSvc.listReports(
      db,
      st && ['open', 'confirmed', 'rejected', 'resolved'].includes(st) ? st : undefined,
    ),
  );
});
route('POST', '/api/admin/reports/:id', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const admin = requireAdmin(session);
  return ok(
    ctx,
    await reportsSvc.actOnReport(
      db,
      admin.id,
      paramId(params, 'id'),
      parse(reportsSvc.adminReportSchema, body),
    ),
  );
});
route('GET', '/api/admin/errors', { auth: true }, async ({ ctx, db, session }) => {
  requireAdmin(session);
  return ok(ctx, await monitoring.listErrors(db));
});
route('POST', '/api/admin/errors/:fp/resolve', { auth: true }, async ({ ctx, db, session, params }) => {
  requireAdmin(session);
  const fp = params.fp ?? '';
  if (!/^[0-9a-f]{32}$/.test(fp)) throw notFound();
  await monitoring.resolveError(db, fp);
  return ok(ctx, { resolved: true });
});

route('GET', '/api/admin/config', { auth: true }, async ({ ctx, db, session }) => {
  requireAdmin(session);
  const secrets = await Promise.all(MANAGED_SECRETS.map((n) => getSecretStatus(db, n)));
  const gemini = secrets.find((x) => x.name === 'GEMINI_API_KEY');
  return ok(ctx, {
    ...getSystemConfig(),
    secrets,
    geminiModel: await getActiveGeminiModel(db),
    geminiFallback: await getFallbackGeminiModel(db),
    geminiKeyReady: !!gemini?.source && gemini.readable,
  });
});

route(
  'POST',
  '/api/admin/config/test/:target',
  { auth: true },
  async ({ ctx, db, session, params, body }) => {
    const admin = requireAdmin(session);
    await consumeRateLimit(db, `config-test:${admin.id}`, 20, 600);
    const target = params.target;
    if (target === 'database') return ok(ctx, await testDatabase(db));
    if (target === 'gemini')
      return ok(
        ctx,
        await testGemini(
          fetch,
          // Permite testar um modelo antes de ativá-lo; sem corpo, usa o modelo ativo.
          parse(geminiConfigTestSchema, body ?? {}).model ?? (await getActiveGeminiModel(db)).model,
          await getSecretValue(db, 'GEMINI_API_KEY'),
        ),
      );
    if (target === 'youtube') return ok(ctx, await testYouTube(await getSecretValue(db, 'YOUTUBE_API_KEY')));
    throw notFound('Teste inexistente.');
  },
);

// Segredos de integração: somente escrita (o valor nunca volta ao navegador).
route('PUT', '/api/admin/secrets/:name', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const admin = requireAdmin(session);
  const name = params.name ?? '';
  if (!isManagedSecret(name)) throw notFound('Segredo não gerenciável pelo painel.');
  const { value } = parse(secretValueSchema, body);
  await consumeRateLimit(db, `secret-set:${admin.id}`, 20, 600);
  await setSecret(db, name, value, admin.id);
  return ok(ctx, await getSecretStatus(db, name));
});

route('DELETE', '/api/admin/secrets/:name', { auth: true }, async ({ ctx, db, session, params }) => {
  const admin = requireAdmin(session);
  const name = params.name ?? '';
  if (!isManagedSecret(name)) throw notFound('Segredo não gerenciável pelo painel.');
  await deleteSecret(db, name, admin.id);
  return ok(ctx, await getSecretStatus(db, name));
});

// ---------- Laboratório de APIs (admin) ----------
// ---------- Arquivo Real (editais) ----------
route('GET', '/api/editais', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await editaisSvc.listEditais(db, requireUser(session).id)),
);
route('POST', '/api/editais', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `edital-create:${user.id}`, 20, 3600);
  return ok(ctx, await editaisSvc.createUpload(db, user.id, parse(editalCreateSchema, body)), 201);
});
route('POST', '/api/editais/link', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `edital-link:${user.id}`, 10, 3600);
  return ok(ctx, await editaisSvc.createFromLink(db, user.id, parse(editalLinkSchema, body)), 201);
});
route('GET', '/api/editais/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await editaisSvc.getEdital(db, requireUser(session).id, paramId(params, 'id'))),
);
route(
  'PUT',
  '/api/editais/:id/chunks/:idx',
  { auth: true, rawMaxBytes: EDITAL_CHUNK_BYTES },
  async ({ ctx, db, session, params, body }) => {
    const user = requireUser(session);
    await consumeRateLimit(db, `edital-chunk:${user.id}`, 300, 3600);
    const idx = Number(params.idx);
    return ok(ctx, await editaisSvc.putChunk(db, user.id, paramId(params, 'id'), idx, body as Uint8Array));
  },
);
route('POST', '/api/editais/:id/finalize', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await editaisSvc.finalizeUpload(db, requireUser(session).id, paramId(params, 'id'))),
);
route('POST', '/api/editais/:id/extract', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `edital-extract:${user.id}`, 10, 3600);
  return ok(ctx, await editaisSvc.extractEdital(db, user.id, paramId(params, 'id')));
});
route(
  'PUT',
  '/api/editais/:id/review',
  { auth: true, jsonMaxBytes: 1024 * 1024 },
  async ({ ctx, db, session, params, body }) =>
    ok(ctx, await editaisSvc.saveReview(db, requireUser(session).id, paramId(params, 'id'), body)),
);
route('PUT', '/api/editais/:id/kind', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const { isCurrent } = parse(zod.object({ isCurrent: zod.boolean() }), body);
  return ok(
    ctx,
    await editaisSvc.setEditalKind(db, requireUser(session).id, paramId(params, 'id'), isCurrent),
  );
});
route('POST', '/api/editais/:id/approve', { auth: true }, async ({ ctx, db, session, params, body }) =>
  ok(
    ctx,
    await editaisSvc.approveEdital(
      db,
      requireUser(session).id,
      paramId(params, 'id'),
      parse(editalApproveSchema, body),
    ),
  ),
);
route('POST', '/api/editais/:id/cancel', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await editaisSvc.cancelEdital(db, requireUser(session).id, paramId(params, 'id'))),
);
route('DELETE', '/api/editais/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await editaisSvc.deleteEdital(db, requireUser(session).id, paramId(params, 'id'))),
);
route('GET', '/api/journey', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await getJourney(db, requireUser(session).id)),
);
route('GET', '/api/observatory', { auth: true }, async ({ ctx, db, session, request }) => {
  const raw = Number(new URL(request.url).searchParams.get('days') ?? '30');
  const days = [7, 30, 90].includes(raw) ? raw : 30;
  return ok(ctx, await getObservatory(db, requireUser(session).id, days));
});
route('GET', '/api/syllabus', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await editaisSvc.getSyllabus(db, requireUser(session).id)),
);

// ---------- Academia Legacy ----------
/** Limite de gerações por IA (custo): rajada por minuto e teto diário por usuário. */
async function aiQuota(db: Db, userId: string, op: string, perDay: number) {
  // Pré-condições da IA (idade, e-mail, chave do usuário, interruptor e tetos) antes de reservar a etapa:
  // assim o usuário recebe a mensagem clara e o curso/aula não fica marcado como "falhou".
  await aiAccess.resolveGeminiKey(db, userId);
  await consumeRateLimit(db, `ai:${op}:min:${userId}`, 4, 60);
  await consumeRateLimit(db, `ai:${op}:day:${userId}`, perDay, 86400);
}
route('GET', '/api/academia', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await academia.getAcademia(db, requireUser(session).id)),
);
route('GET', '/api/academia/subjects/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await academia.getSubjectCourse(db, requireUser(session).id, paramId(params, 'id'))),
);
route(
  'POST',
  '/api/academia/subjects/:id/structure',
  { auth: true },
  async ({ ctx, db, session, params }) => {
    const user = requireUser(session);
    await aiQuota(db, user.id, 'pedagogo', 60);
    return ok(ctx, await academia.structureSubject(db, user.id, paramId(params, 'id')));
  },
);
route(
  'POST',
  '/api/academia/subjects/:id/reuse',
  { auth: true },
  async ({ ctx, db, session, params, body }) => {
    const user = requireUser(session);
    const { sourceSubjectId } = parse(zod.object({ sourceSubjectId: idSchema }), body);
    await consumeRateLimit(db, `reuse:${user.id}`, 30, 3600);
    await courseReuse.reuseCourse(db, user.id, paramId(params, 'id'), sourceSubjectId);
    return ok(ctx, await academia.getSubjectCourse(db, user.id, paramId(params, 'id')));
  },
);
route('GET', '/api/lessons/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await academia.getLesson(db, requireUser(session).id, paramId(params, 'id'))),
);
route('POST', '/api/lessons/:id/generate', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const user = requireUser(session);
  const { level } = parse(generateLessonSchema, body ?? {});
  await aiQuota(db, user.id, 'professor', 80);
  return ok(ctx, await academia.generateLesson(db, user.id, paramId(params, 'id'), fetch, level));
});
route('POST', '/api/lessons/:id/studio', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  await aiQuota(db, user.id, 'estudio', 80);
  return ok(ctx, await academia.generateStudio(db, user.id, paramId(params, 'id')));
});
route(
  'POST',
  '/api/lessons/:id/versions/:version/restore',
  { auth: true },
  async ({ ctx, db, session, params }) => {
    const user = requireUser(session);
    const version = parse(zod.coerce.number().int().min(0).max(10_000), params.version);
    await consumeRateLimit(db, `restore:${user.id}`, 60, 3600);
    return ok(ctx, await academia.restoreLessonVersion(db, user.id, paramId(params, 'id'), version));
  },
);
route('POST', '/api/lessons/:id/readings', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `wiki:${user.id}`, 60, 86400);
  return ok(ctx, await academia.curateReadings(db, user.id, paramId(params, 'id')));
});
route('POST', '/api/lessons/:id/quiz', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  await aiQuota(db, user.id, 'examinador', 80);
  return ok(ctx, await academia.generateQuiz(db, user.id, paramId(params, 'id')));
});
route('POST', '/api/lessons/:id/videos', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `yt:curador:${user.id}`, 40, 86400);
  return ok(ctx, await academia.curateVideos(db, user.id, paramId(params, 'id')));
});
route('POST', '/api/lessons/:id/steps', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const { step } = parse(stepSchema, body);
  return ok(ctx, await academia.markStep(db, requireUser(session).id, paramId(params, 'id'), step));
});
route('POST', '/api/lessons/:id/attempt', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await arena.startLessonAttempt(db, requireUser(session).id, paramId(params, 'id')), 201),
);
route('GET', '/api/library', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await academia.getLibrary(db, requireUser(session).id)),
);

// ---------- Arena, Simulados e Bestiário ----------
route('GET', '/api/arena', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await arena.getArena(db, requireUser(session).id)),
);
route('POST', '/api/arena/practice', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const input = parse(practiceSchema, body);
  await consumeRateLimit(db, `arena:start:${user.id}`, 60, 86400);
  return ok(ctx, await arena.startPractice(db, user.id, input.subjectId, input.count), 201);
});
route('POST', '/api/arena/generate', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const input = parse(generatePracticeSchema, body);
  await aiQuota(db, user.id, 'examinador', 80);
  return ok(ctx, await arena.generatePractice(db, user.id, input.subjectId), 201);
});
route('POST', '/api/arena/bestiary', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const input = parse(zod.object({ subjectId: idSchema.optional() }), body ?? {});
  return ok(ctx, await arena.startBestiary(db, user.id, input.subjectId), 201);
});
route('GET', '/api/simulados', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await arena.getSimuladoSetup(db, requireUser(session).id)),
);
route('POST', '/api/simulados', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const input = parse(simuladoSchema, body);
  await consumeRateLimit(db, `simulado:${user.id}`, 10, 86400);
  return ok(ctx, await arena.startSimulado(db, user.id, input), 201);
});
route('GET', '/api/bestiary', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await arena.getBestiary(db, requireUser(session).id)),
);
route('GET', '/api/attempts/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await arena.getAttempt(db, requireUser(session).id, paramId(params, 'id'))),
);
route('PUT', '/api/attempts/:id/answers', { auth: true }, async ({ ctx, db, session, params, body }) =>
  ok(
    ctx,
    await arena.saveAnswer(db, requireUser(session).id, paramId(params, 'id'), parse(answerSchema, body)),
  ),
);
route('POST', '/api/attempts/:id/submit', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await arena.submitAttempt(db, requireUser(session).id, paramId(params, 'id'))),
);
route('GET', '/api/attempts/:id/result', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await arena.getResult(db, requireUser(session).id, paramId(params, 'id'))),
);

// ---------- Revisões, Missões, Conquistas, Meu Dia, Bancas ----------
route('GET', '/api/reviews', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await reviews.getDeck(db, requireUser(session).id)),
);
route('POST', '/api/reviews/:id', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const { grade } = parse(reviewGradeSchema, body);
  return ok(ctx, await reviews.gradeCard(db, requireUser(session).id, paramId(params, 'id'), grade));
});
route('GET', '/api/missions', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await getMissions(db, requireUser(session).id)),
);
route('POST', '/api/missions/claim', { auth: true }, async ({ ctx, db, session, body }) => {
  const { code } = parse(missionClaimSchema, body);
  return ok(ctx, await claimMission(db, requireUser(session).id, code));
});
route('GET', '/api/achievements', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await listAchievements(db, requireUser(session).id)),
);
route('GET', '/api/wallet', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await getWallet(db, requireUser(session).id)),
);
route('GET', '/api/skills', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await getSkills(db, requireUser(session).id)),
);
route('GET', '/api/today', { auth: true }, async ({ ctx, db, session, request }) =>
  ok(
    ctx,
    await getToday(db, requireUser(session).id, new URL(request.url).searchParams.get('date') ?? undefined),
  ),
);
// ---------- Provas anteriores e Mapa de Incidência ----------
route('GET', '/api/provas', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await provas.listExams(db, requireUser(session).id)),
);
route('POST', '/api/provas', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `prova-create:${user.id}`, 30, 3600);
  const input = parse(
    zod.object({
      fileName: zod
        .string()
        .trim()
        .min(1)
        .max(200)
        .refine((n) => /\.pdf$/i.test(n), 'Envie um arquivo .pdf.'),
      sizeBytes: zod.number().int().min(100).max(EDITAL_MAX_BYTES, 'O PDF deve ter no máximo 30 MB.'),
      sha256: zod.string().regex(/^[a-f0-9]{64}$/),
    }),
    body,
  );
  return ok(ctx, await provas.createExamUpload(db, user.id, input), 201);
});
route('POST', '/api/provas/link', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `prova-link:${user.id}`, 20, 3600);
  const { url } = parse(
    zod.object({ url: zod.string().trim().max(2000).url('Informe um link válido.') }),
    body,
  );
  return ok(ctx, await provas.createExamFromLink(db, user.id, { url }), 201);
});
route(
  'PUT',
  '/api/provas/:id/chunks/:idx',
  { auth: true, rawMaxBytes: EDITAL_CHUNK_BYTES },
  async ({ ctx, db, session, params, body }) =>
    ok(
      ctx,
      await provas.putExamChunk(
        db,
        requireUser(session).id,
        paramId(params, 'id'),
        Number(params.idx),
        body as Uint8Array,
      ),
    ),
);
route('POST', '/api/provas/:id/finalize', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await provas.finalizeExam(db, requireUser(session).id, paramId(params, 'id'))),
);
const analyzeSchema = zod
  .object({
    importQuestions: zod.boolean().optional(),
    answerKey: zod.string().max(4000).nullable().optional(),
  })
  .default({});
route('POST', '/api/provas/:id/analyze', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const user = requireUser(session);
  await aiQuota(db, user.id, 'analista', 30);
  const opts = parse(analyzeSchema, body ?? {});
  return ok(ctx, await provas.analyzeExam(db, user.id, paramId(params, 'id'), fetch, opts));
});
route('DELETE', '/api/provas/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await provas.deleteExam(db, requireUser(session).id, paramId(params, 'id'))),
);
route('GET', '/api/incidencia', { auth: true }, async ({ ctx, db, session, request }) => {
  const sp = new URL(request.url).searchParams;
  const sid = sp.get('subjectId');
  const yearsRaw = Number(sp.get('anos') ?? '0');
  return ok(
    ctx,
    await provas.getIncidence(db, requireUser(session).id, {
      subjectId: sid && idSchema.safeParse(sid).success ? sid : null,
      lastYears: [3, 5, 10].includes(yearsRaw) ? yearsRaw : null,
    }),
  );
});
route('GET', '/api/bancas', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await bancas.getBoard(db, requireUser(session).id)),
);
route('POST', '/api/bancas/research', { auth: true }, async ({ ctx, db, session }) => {
  const user = requireUser(session);
  await aiQuota(db, user.id, 'explorador', 10);
  return ok(ctx, await bancas.researchBoard(db, user.id));
});

// ---------- Oráculo (Mentor) ----------
// ---------- Salão dos Mestres (D024) ----------
route('GET', '/api/tutors/hall', { auth: true }, async ({ ctx, db, session, request }) => {
  const q = new URL(request.url).searchParams.get('positionId');
  const positionId = q && idSchema.safeParse(q).success ? q : null;
  if (q && !positionId) throw notFound();
  return ok(ctx, await tutorsSvc.getHall(db, requireUser(session).id, positionId));
});
route('POST', '/api/tutors/convoke', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const input = parse(convokeSchema, body);
  await aiQuota(db, user.id, 'mestres', 20);
  return ok(ctx, await tutorsSvc.convokeTutors(db, user.id, input.positionId, fetch, input.newFor));
});
route('PATCH', '/api/tutors/:id', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `tutor-edit:${user.id}`, 60, 600);
  return ok(
    ctx,
    await tutorsSvc.updateTutor(db, user.id, paramId(params, 'id'), parse(tutorUpdateSchema, body)),
  );
});
route('PUT', '/api/tutors/subjects/:id', { auth: true }, async ({ ctx, db, session, params, body }) =>
  ok(
    ctx,
    await tutorsSvc.assignTutor(
      db,
      requireUser(session).id,
      paramId(params, 'id'),
      parse(assignSchema, body).tutorId,
    ),
  ),
);
route('POST', '/api/tutors/:id/duels', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  const tutorId = paramId(params, 'id');
  await tutorsSvc.ownedTutor(db, user.id, tutorId); // posse antes de cota/IA (IDOR → 404)
  // Duelo é treino, mas também não acontece durante avaliação formal (mesma trava do Oráculo).
  if (await arena.hasOpenFormalAttempt(db, user.id))
    throw new HttpError(
      409,
      'evaluation_in_progress',
      'Os Mestres não duelam durante avaliações e simulados. Entregue a prova para voltar ao salão.',
    );
  await aiQuota(db, user.id, 'duelo', 60);
  return ok(ctx, await tutorsSvc.startDuel(db, user.id, tutorId));
});
route('POST', '/api/tutors/duels/:id/answer', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `duel-answer:${user.id}`, 30, 60);
  return ok(
    ctx,
    await tutorsSvc.answerDuel(db, user.id, paramId(params, 'id'), parse(duelAnswerSchema, body).choice),
  );
});
route('GET', '/api/tutors/:id/conversations', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await oracle.listTutorConversations(db, requireUser(session).id, paramId(params, 'id'))),
);

route('GET', '/api/oracle/status', { auth: true }, async ({ ctx, db, session }) => {
  requireUser(session);
  return ok(ctx, await oracle.getOracleStatus(db, requireUser(session).id));
});
route('GET', '/api/oracle/conversations', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await oracle.listConversations(db, requireUser(session).id)),
);
route('GET', '/api/oracle/conversations/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await oracle.getConversation(db, requireUser(session).id, paramId(params, 'id'))),
);
route('DELETE', '/api/oracle/conversations/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await oracle.deleteConversation(db, requireUser(session).id, paramId(params, 'id'))),
);
route('POST', '/api/oracle/messages', { auth: true }, async ({ ctx, db, session, body }) => {
  const user = requireUser(session);
  const input = parse(oracleSendSchema, body);
  // 15_AVALIACOES: o Oráculo não ajuda durante avaliação formal em andamento.
  if (await arena.hasOpenFormalAttempt(db, user.id))
    throw new HttpError(
      409,
      'evaluation_in_progress',
      'O Oráculo fica em silêncio durante avaliações e simulados. Entregue a prova para voltar a consultá-lo.',
    );
  // Controle de consumo de IA por usuário: rajada curta e teto diário.
  await aiAccess.resolveGeminiKey(db, user.id);
  await consumeRateLimit(db, `oracle:min:${user.id}`, 6, 60);
  await consumeRateLimit(db, `oracle:day:${user.id}`, 100, 86400);
  return ok(ctx, await oracle.sendMessage(db, user.id, input));
});

route('GET', '/api/admin/lab/gemini/models', { auth: true }, async ({ ctx, db, session }) => {
  const admin = requireAdmin(session);
  await consumeRateLimit(db, `lab-models:${admin.id}`, 20, 600);
  return ok(ctx, await labListModels(db, admin.id));
});
route('PUT', '/api/admin/settings/gemini-model', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  const { model } = parse(setGeminiModelSchema, body);
  return ok(ctx, await labSetActiveModel(db, admin.id, model));
});
route('PUT', '/api/admin/settings/gemini-fallback', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  const { model } = parse(setGeminiFallbackSchema, body);
  return ok(ctx, await labSetFallbackModel(db, admin.id, model));
});
route('PUT', '/api/admin/settings/gemini-role', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  const input = parse(
    zod.object({
      role: zod.enum(['content', 'tutor']),
      model: zod
        .string()
        .regex(/^[a-zA-Z0-9.\-_]{2,120}$/)
        .nullable(),
    }),
    body,
  );
  return ok(ctx, await labSetRoleModel(db, admin.id, input.role, input.model));
});
route('POST', '/api/admin/lab/gemini/auto', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  const { role } = parse(zod.object({ role: zod.enum(['content', 'tutor']) }), body);
  await consumeRateLimit(db, `lab:auto:${admin.id}`, 10, 3600);
  return ok(ctx, await labAutoRole(db, admin.id, role));
});
route('POST', '/api/admin/lab/gemini/generate', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  const input = parse(geminiTestSchema, body);
  await consumeRateLimit(db, `lab-gemini:${admin.id}`, 10, 600);
  return ok(ctx, await labGenerate(db, admin.id, input));
});
route('POST', '/api/admin/lab/youtube/search', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  const input = parse(youtubeSearchSchema, body);
  await consumeRateLimit(db, `lab-youtube:${admin.id}`, 10, 600);
  return ok(ctx, await labYouTubeSearch(db, admin.id, input));
});

// ---------------- Central de Atendimento (D020) ----------------
route('GET', '/api/support/overview', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await supportSvc.getUserOverview(db, requireUser(session).id)),
);
route('GET', '/api/support/changelog', { auth: true }, async ({ ctx, session }) => {
  requireUser(session);
  return ok(ctx, CHANGELOG);
});
route('POST', '/api/support/tickets', { auth: true }, async ({ ctx, db, session, body, origin }) => {
  const user = requireUser(session);
  const input = parse(supportSvc.newTicketSchema, body);
  await consumeRateLimit(db, `support-new:${user.id}`, 5, 600);
  return ok(ctx, await supportSvc.createTicket(db, user.id, input, origin));
});
route('GET', '/api/support/tickets', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await supportSvc.listMyTickets(db, requireUser(session).id)),
);
route('GET', '/api/support/tickets/:id', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  return ok(ctx, await supportSvc.getTicket(db, user.id, paramId(params, 'id'), false));
});
route(
  'POST',
  '/api/support/tickets/:id/messages',
  { auth: true },
  async ({ ctx, db, session, params, body }) => {
    const user = requireUser(session);
    const input = parse(supportSvc.replySchema, body);
    await consumeRateLimit(db, `support-msg:${user.id}`, 30, 600);
    return ok(ctx, await supportSvc.userReply(db, user.id, paramId(params, 'id'), input.body));
  },
);
route('POST', '/api/support/tickets/:id/rate', { auth: true }, async ({ ctx, db, session, params, body }) =>
  ok(
    ctx,
    await supportSvc.rateTicket(
      db,
      requireUser(session).id,
      paramId(params, 'id'),
      parse(supportSvc.rateSchema, body),
    ),
  ),
);
route('POST', '/api/support/tickets/:id/cancel', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await supportSvc.cancelTicket(db, requireUser(session).id, paramId(params, 'id'))),
);
route('GET', '/api/support/kb', { auth: true }, async ({ ctx, db, session, request }) => {
  requireUser(session);
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 80);
  return ok(ctx, await kbSvc.listArticles(db, { q: q || undefined }));
});
route('GET', '/api/support/kb/:id', { auth: true }, async ({ ctx, db, session, params }) => {
  const user = requireUser(session);
  return ok(ctx, await kbSvc.readArticle(db, paramId(params, 'id'), user.role === 'admin'));
});
route('POST', '/api/support/kb/:id/vote', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const user = requireUser(session);
  await consumeRateLimit(db, `kb-vote:${user.id}:${paramId(params, 'id')}`, 1, 86400);
  await kbSvc.voteArticle(db, paramId(params, 'id'), parse(kbVoteSchema, body).helpful);
  return ok(ctx, { ok: true });
});
// Equipe (administradores)
route('GET', '/api/admin/support/overview', { auth: true }, async ({ ctx, db, session, request }) => {
  requireAdmin(session);
  const r = Number(new URL(request.url).searchParams.get('range') ?? '7');
  return ok(ctx, await supportSvc.getStaffOverview(db, r === 90 ? 90 : r === 30 ? 30 : 7));
});
route('GET', '/api/admin/support/tickets', { auth: true }, async ({ ctx, db, session, request }) => {
  requireAdmin(session);
  const sp = new URL(request.url).searchParams;
  return ok(
    ctx,
    await supportSvc.listTickets(db, {
      status: sp.get('status') ?? undefined,
      priority: sp.get('priority') ?? undefined,
      q: (sp.get('q') ?? '').trim().slice(0, 80) || undefined,
    }),
  );
});
route('POST', '/api/admin/support/next', { auth: true }, async ({ ctx, db, session }) =>
  ok(ctx, await supportSvc.takeNext(db, requireAdmin(session).id)),
);
route('GET', '/api/admin/support/tickets/:id', { auth: true }, async ({ ctx, db, session, params }) =>
  ok(ctx, await supportSvc.getTicket(db, requireAdmin(session).id, paramId(params, 'id'), true)),
);
route(
  'POST',
  '/api/admin/support/tickets/:id/messages',
  { auth: true },
  async ({ ctx, db, session, params, body, origin }) => {
    const admin = requireAdmin(session);
    return ok(
      ctx,
      await supportSvc.staffReply(
        db,
        admin.id,
        paramId(params, 'id'),
        parse(supportSvc.staffReplySchema, body),
        origin,
      ),
    );
  },
);
route(
  'PATCH',
  '/api/admin/support/tickets/:id',
  { auth: true },
  async ({ ctx, db, session, params, body }) => {
    const admin = requireAdmin(session);
    return ok(
      ctx,
      await supportSvc.staffUpdate(
        db,
        admin.id,
        paramId(params, 'id'),
        parse(supportSvc.staffUpdateSchema, body),
      ),
    );
  },
);
route('GET', '/api/admin/kb', { auth: true }, async ({ ctx, db, session }) => {
  requireAdmin(session);
  return ok(ctx, await kbSvc.listArticles(db, { all: true }));
});
route('POST', '/api/admin/kb', { auth: true }, async ({ ctx, db, session, body }) => {
  const admin = requireAdmin(session);
  return ok(ctx, await kbSvc.saveArticle(db, admin.id, null, parse(kbSvc.kbArticleSchema, body)));
});
route('PUT', '/api/admin/kb/:id', { auth: true }, async ({ ctx, db, session, params, body }) => {
  const admin = requireAdmin(session);
  return ok(
    ctx,
    await kbSvc.saveArticle(db, admin.id, paramId(params, 'id'), parse(kbSvc.kbArticleSchema, body)),
  );
});
route('DELETE', '/api/admin/kb/:id', { auth: true }, async ({ ctx, db, session, params }) => {
  requireAdmin(session);
  await kbSvc.deleteArticle(db, paramId(params, 'id'));
  return ok(ctx, { ok: true });
});

async function readRawBody(request: Request, max: number): Promise<Uint8Array> {
  const len = Number(request.headers.get('content-length') ?? '0');
  if (len > max) throw new HttpError(413, 'payload_too_large', 'Arquivo muito grande.');
  const buf = new Uint8Array(await request.arrayBuffer());
  if (buf.length > max) throw new HttpError(413, 'payload_too_large', 'Arquivo muito grande.');
  if (buf.length === 0) throw new HttpError(400, 'empty_body', 'Arquivo vazio.');
  return buf;
}

async function readJsonBody(request: Request, max: number): Promise<unknown> {
  const m = request.method.toUpperCase();
  if (m === 'GET' || m === 'HEAD') return undefined;
  const len = Number(request.headers.get('content-length') ?? '0');
  if (len > max) throw new HttpError(413, 'payload_too_large', 'Requisição muito grande.');
  const text = await request.text();
  if (text.length > max) throw new HttpError(413, 'payload_too_large', 'Requisição muito grande.');
  if (!text) return {};
  if (text.length > max) throw new HttpError(413, 'payload_too_large', 'Requisição muito grande.');
  const ct = request.headers.get('content-type') ?? '';
  if (!ct.includes('application/json')) throw new HttpError(415, 'unsupported_media_type', 'Envie JSON.');
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'invalid_json', 'JSON inválido.');
  }
}

function publicOrigin(request: Request, appOrigin?: string): string {
  if (appOrigin) return new URL(appOrigin).origin;
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host');
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  return host ? `${proto ?? 'https'}://${host}` : url.origin;
}

/** Ponto de entrada único da API (Vercel Function e middleware do Vite dev). */
/** Rotas sempre abertas (inclusive em manutenção). */
const OPEN_PATHS = new Set(['/api/health', '/api/public/info', '/api/telemetry/error', '/api/cron/daily']);

export async function handleApiRequest(request: Request): Promise<Response> {
  const ctx: RequestContext = { requestId: randomUUID(), cookies: [] };
  try {
    const env = getEnv();
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const candidates = routes.filter((r) => r.pattern.test(url.pathname));
    if (candidates.length === 0) throw notFound('Rota não encontrada.');
    const matched = candidates.find((r) => r.method === method);
    if (!matched) throw new HttpError(405, 'method_not_allowed', 'Método não permitido.');

    assertSameOrigin(request, env.APP_ORIGIN);
    const secure = isSecureRequest(request) || env.isProductionLike;
    const db = getDb();
    const token = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE];
    const session = await resolveSession(db, token);
    if (token && !session) ctx.cookies.push(clearSessionCookie(secure));
    if (session?.renewedMaxAge)
      ctx.cookies.push(
        serializeSessionCookie(session.token, { secure, maxAgeSeconds: session.renewedMaxAge }),
      );
    if (matched.auth && !session) throw unauthorized();
    const path = url.pathname.replace(/\/$/, '');
    if (!path.startsWith('/api/auth/') && !OPEN_PATHS.has(path)) {
      // Modo manutenção (administradores continuam com acesso).
      if (session?.user.role !== 'admin') {
        const ps = await getPlatformSettings(db);
        if (ps['site.maintenance'] === 'true')
          throw new HttpError(
            503,
            'maintenance',
            ps['site.maintenanceMessage'] || 'O reino está em manutenção. Volte em alguns minutos.',
          );
      }
      // Menores de 18 anos: só conta (exportar/excluir) e sessão.
      if (session?.user.age === 'minor' && !path.startsWith('/api/account'))
        throw new HttpError(403, 'age_restricted', 'O Concurso Legacy é destinado a maiores de 18 anos.');
    }

    const m = matched.pattern.exec(url.pathname)!;
    const params: Record<string, string> = {};
    matched.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1]!)));
    const body = matched.rawMaxBytes
      ? await readRawBody(request, matched.rawMaxBytes)
      : await readJsonBody(request, matched.jsonMaxBytes ?? MAX_BODY_BYTES);
    return await matched.handler({
      request,
      ctx,
      db,
      params,
      session,
      body,
      secure,
      origin: publicOrigin(request, env.APP_ORIGIN),
    });
  } catch (err) {
    if (err instanceof ConfigError) {
      console.error(`[api] ${err.message}`);
      // No /api/health, informa QUAIS variáveis faltam (somente nomes) para facilitar o deploy.
      const isHealth = new URL(request.url).pathname.replace(/\/$/, '') === '/api/health';
      return fail(
        ctx,
        new HttpError(
          503,
          'service_unavailable',
          isHealth && err.variables.length
            ? `Configuração do servidor pendente. Verifique na Vercel (Settings › Environment Variables) e faça Redeploy: ${err.variables.join(', ')}.`
            : 'Serviço temporariamente indisponível (configuração do servidor pendente).',
        ),
      );
    }
    if (!(err instanceof HttpError)) {
      // Erro inesperado (5xx): agrupa e alerta o administrador, sem dados pessoais.
      try {
        await monitoring.recordError(getDb(), {
          source: 'server',
          route: `${request.method} ${new URL(request.url).pathname}`,
          code: err instanceof Error ? err.name : 'UnknownError',
          message: err instanceof Error ? err.message.split('\nparams:')[0]! : String(err),
        });
      } catch {
        /* sem banco: só o log da Vercel */
      }
    }
    return fail(ctx, err);
  }
}
