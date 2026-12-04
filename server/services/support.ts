/**
 * Central de Atendimento (D020): chamados, conversa com a equipe, SLA, satisfação (CSAT) e indicadores.
 * - O usuário só vê os próprios chamados; a equipe (administradores) vê todos.
 * - Indicadores da plataforma são agregados (sem dados de outros usuários).
 * - Mudanças de status geram mensagens de sistema (histórico e feed de atividades).
 */
import { and, asc, desc, eq, gte, inArray, isNull, lt, max, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { contentReports, profiles, sessions, supportMessages, supportTickets, users } from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { sendEmail } from '../auth/email.js';
import { getPlatformSettings } from './platform.js';
import { audit } from './audit.js';
import { todaySaoPaulo } from '../../shared/domain/age.js';
import {
  CATEGORY_LABEL,
  SLA_HOURS,
  STATUS_LABEL,
  SUPPORT_CATEGORIES,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
  slaUsage,
  ticketCode,
  type SupportCategory,
  type SupportPriority,
  type SupportStatus,
} from '../../shared/domain/support.js';
import type {
  SupportOverviewDto,
  SupportStaffDto,
  SupportTeamMember,
  TicketDetailDto,
  TicketSummaryDto,
} from '../../shared/api.js';

export const newTicketSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(5, 'Descreva o assunto (mín. 5 caracteres).')
    .max(140, 'Máximo de 140 caracteres.'),
  category: z.enum(SUPPORT_CATEGORIES),
  priority: z.enum(SUPPORT_PRIORITIES).default('media'),
  message: z.string().trim().min(10, 'Conte um pouco mais (mín. 10 caracteres).').max(5000),
  contextPath: z
    .string()
    .max(200)
    .regex(/^\/[\w\-/?=&%.]*$/)
    .optional(),
});
export const replySchema = z.object({ body: z.string().trim().min(2).max(5000) });
export const rateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
export const staffReplySchema = z.object({
  body: z.string().trim().min(2).max(5000),
  internal: z.boolean().default(false),
  status: z.enum(['em_atendimento', 'aguardando_usuario', 'resolvido']).optional(),
});
export const staffUpdateSchema = z.object({
  status: z.enum(SUPPORT_STATUSES).optional(),
  priority: z.enum(SUPPORT_PRIORITIES).optional(),
  assigneeId: z.string().min(8).max(64).nullable().optional(),
});

type Row = typeof supportTickets.$inferSelect;
const DAY = 86400_000;
const OPEN: SupportStatus[] = ['aberto', 'em_atendimento', 'aguardando_usuario'];

function summary(
  t: Row,
  extra: { userName?: string | null; assigneeName?: string | null } = {},
): TicketSummaryDto {
  return {
    id: t.id,
    code: ticketCode(t.number),
    subject: t.subject,
    category: t.category,
    priority: t.priority,
    status: t.status,
    createdAt: t.createdAt,
    lastActivityAt: t.lastActivityAt,
    firstResponseAt: t.firstResponseAt,
    resolvedAt: t.resolvedAt,
    rating: t.rating,
    slaUsage: slaUsage(t),
    userName: extra.userName ?? null,
    assigneeId: t.assigneeId,
    assigneeName: extra.assigneeName ?? null,
  };
}

async function names(db: Db, ids: Array<string | null>): Promise<Map<string, string>> {
  const u = [...new Set(ids.filter((x): x is string => !!x))];
  if (!u.length) return new Map();
  const rows = await db
    .select({ id: profiles.userId, name: profiles.displayName })
    .from(profiles)
    .where(inArray(profiles.userId, u));
  return new Map(rows.map((r) => [r.id, r.name]));
}

async function staffEmail(db: Db): Promise<string | null> {
  const s = await getPlatformSettings(db);
  if (s['legal.contactEmail']) return s['legal.contactEmail'];
  const a = await db.select({ email: users.email }).from(users).where(eq(users.role, 'admin')).limit(1);
  return a[0]?.email ?? null;
}

async function systemNote(db: Db, ticketId: string, body: string, authorId: string | null) {
  await db.insert(supportMessages).values({ id: newId(), ticketId, authorId, role: 'system', body });
}

// ---------------- Usuário ----------------
export async function createTicket(
  db: Db,
  userId: string,
  input: z.infer<typeof newTicketSchema>,
  origin: string,
): Promise<TicketDetailDto> {
  const recent = await db
    .select({ n: sql<number>`count(*)` })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.userId, userId),
        gte(supportTickets.createdAt, new Date(Date.now() - DAY).toISOString()),
      ),
    );
  if (Number(recent[0]?.n ?? 0) >= 10)
    throw new HttpError(429, 'rate_limited', 'Limite de 10 chamados por dia atingido.');
  const id = newId();
  const now = nowIso();
  // Número sequencial com nova tentativa em caso de corrida (a coluna é única).
  for (let attempt = 0; attempt < 5; attempt++) {
    const m = await db.select({ n: max(supportTickets.number) }).from(supportTickets);
    const number = Math.max(1000, Number(m[0]?.n ?? 1000)) + 1 + attempt;
    try {
      await db.insert(supportTickets).values({
        id,
        number,
        userId,
        subject: input.subject,
        category: input.category,
        priority: input.priority,
        status: 'aberto',
        contextPath: input.contextPath ?? null,
        lastActivityAt: now,
        updatedAt: now,
      });
      break;
    } catch (err) {
      if (
        attempt === 4 ||
        !/UNIQUE/i.test(String((err as Error).message) + String((err as { cause?: unknown }).cause ?? ''))
      )
        throw err;
    }
  }
  await db
    .insert(supportMessages)
    .values({ id: newId(), ticketId: id, authorId: userId, role: 'user', body: input.message });
  await audit(db, {
    actorId: userId,
    action: 'support.ticket_created',
    resourceType: 'support_ticket',
    resourceId: id,
  });
  const t = await getTicketRow(db, id);
  const to = await staffEmail(db);
  if (to)
    await sendEmail(db, {
      to,
      kind: 'support',
      subject: `Novo chamado ${ticketCode(t.number)} — ${CATEGORY_LABEL[t.category]}`,
      text: `Prioridade ${t.priority}: ${t.subject}`,
      link: `${origin}/admin/operacoes?chamado=${id}`,
    });
  return getTicket(db, userId, id, false);
}

async function getTicketRow(db: Db, id: string): Promise<Row> {
  const r = (await db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1))[0];
  if (!r) throw notFound('Chamado não encontrado.');
  return r;
}

async function ownedTicket(db: Db, userId: string, id: string): Promise<Row> {
  const r = await getTicketRow(db, id);
  if (r.userId !== userId) throw notFound('Chamado não encontrado.');
  return r;
}

export async function getTicket(
  db: Db,
  userId: string,
  id: string,
  staff: boolean,
): Promise<TicketDetailDto> {
  const t = staff ? await getTicketRow(db, id) : await ownedTicket(db, userId, id);
  const msgs = await db
    .select()
    .from(supportMessages)
    .where(eq(supportMessages.ticketId, id))
    .orderBy(asc(supportMessages.createdAt));
  const n = await names(db, [t.userId, t.assigneeId, ...msgs.map((m) => m.authorId)]);
  return {
    ...summary(t, {
      userName: t.userId ? n.get(t.userId) : null,
      assigneeName: t.assigneeId ? n.get(t.assigneeId) : null,
    }),
    contextPath: staff ? t.contextPath : null,
    ratingComment: t.ratingComment,
    messages: msgs
      .filter((m) => staff || !m.internal)
      .map((m) => ({
        id: m.id,
        role: m.role,
        body: m.body,
        internal: m.internal,
        authorName:
          m.role === 'staff'
            ? m.authorId
              ? (n.get(m.authorId) ?? 'Equipe')
              : 'Equipe'
            : m.authorId
              ? (n.get(m.authorId) ?? null)
              : null,
        createdAt: m.createdAt,
      })),
  };
}

export async function listMyTickets(db: Db, userId: string): Promise<TicketSummaryDto[]> {
  const rows = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.userId, userId))
    .orderBy(desc(supportTickets.lastActivityAt))
    .limit(200);
  const n = await names(
    db,
    rows.map((r) => r.assigneeId),
  );
  return rows.map((r) => summary(r, { assigneeName: r.assigneeId ? n.get(r.assigneeId) : null }));
}

export async function userReply(db: Db, userId: string, id: string, body: string): Promise<TicketDetailDto> {
  const t = await ownedTicket(db, userId, id);
  if (t.status === 'cancelado')
    throw new HttpError(409, 'invalid_state', 'Chamado cancelado. Abra um novo, se precisar.');
  const now = nowIso();
  await db
    .insert(supportMessages)
    .values({ id: newId(), ticketId: id, authorId: userId, role: 'user', body });
  // Resposta do usuário reabre um resolvido e devolve o chamado à equipe.
  const status: SupportStatus = t.assigneeId ? 'em_atendimento' : 'aberto';
  await db
    .update(supportTickets)
    .set({ status, resolvedAt: null, lastActivityAt: now, updatedAt: now })
    .where(eq(supportTickets.id, id));
  if (t.status === 'resolvido') await systemNote(db, id, 'Chamado reaberto pelo solicitante.', userId);
  return getTicket(db, userId, id, false);
}

export async function rateTicket(db: Db, userId: string, id: string, input: z.infer<typeof rateSchema>) {
  const t = await ownedTicket(db, userId, id);
  if (t.status !== 'resolvido')
    throw new HttpError(409, 'invalid_state', 'Avalie depois que o chamado for resolvido.');
  await db
    .update(supportTickets)
    .set({ rating: input.rating, ratingComment: input.comment ?? null, updatedAt: nowIso() })
    .where(eq(supportTickets.id, id));
  return getTicket(db, userId, id, false);
}

export async function cancelTicket(db: Db, userId: string, id: string) {
  const t = await ownedTicket(db, userId, id);
  if (!OPEN.includes(t.status))
    throw new HttpError(409, 'invalid_state', 'Só é possível cancelar chamados em aberto.');
  const now = nowIso();
  await db
    .update(supportTickets)
    .set({ status: 'cancelado', lastActivityAt: now, updatedAt: now })
    .where(eq(supportTickets.id, id));
  await systemNote(db, id, 'Chamado cancelado pelo solicitante.', userId);
  return getTicket(db, userId, id, false);
}

// ---------------- Equipe (administradores) ----------------
export async function staffReply(
  db: Db,
  staffId: string,
  id: string,
  input: z.infer<typeof staffReplySchema>,
  origin: string,
): Promise<TicketDetailDto> {
  const t = await getTicketRow(db, id);
  const now = nowIso();
  await db.insert(supportMessages).values({
    id: newId(),
    ticketId: id,
    authorId: staffId,
    role: 'staff',
    body: input.body,
    internal: input.internal,
  });
  if (!input.internal) {
    const status: SupportStatus = input.status ?? 'aguardando_usuario';
    await db
      .update(supportTickets)
      .set({
        status,
        assigneeId: t.assigneeId ?? staffId,
        firstResponseAt: t.firstResponseAt ?? now,
        resolvedAt: status === 'resolvido' ? now : null,
        lastActivityAt: now,
        updatedAt: now,
      })
      .where(eq(supportTickets.id, id));
    if (status !== t.status) await systemNote(db, id, `Status: ${STATUS_LABEL[status]}.`, staffId);
    if (t.userId) {
      const u = (
        await db.select({ email: users.email }).from(users).where(eq(users.id, t.userId)).limit(1)
      )[0];
      if (u)
        await sendEmail(db, {
          to: u.email,
          kind: 'support',
          subject: `${ticketCode(t.number)} — ${status === 'resolvido' ? 'chamado resolvido' : 'nova resposta da equipe'}`,
          text: `Assunto: ${t.subject}\n\nA equipe do Concurso Legacy respondeu o seu chamado.`,
          link: `${origin}/app/suporte/chamados/${id}`,
        });
    }
  } else {
    await db
      .update(supportTickets)
      .set({ lastActivityAt: now, updatedAt: now })
      .where(eq(supportTickets.id, id));
  }
  await audit(db, {
    actorId: staffId,
    action: input.internal ? 'support.note' : 'support.reply',
    resourceType: 'support_ticket',
    resourceId: id,
  });
  return getTicket(db, staffId, id, true);
}

export async function staffUpdate(
  db: Db,
  staffId: string,
  id: string,
  input: z.infer<typeof staffUpdateSchema>,
) {
  const t = await getTicketRow(db, id);
  const now = nowIso();
  const patch: Partial<Row> = { updatedAt: now, lastActivityAt: now };
  const notes: string[] = [];
  if (input.priority && input.priority !== t.priority) {
    patch.priority = input.priority;
    notes.push(`Prioridade: ${input.priority}.`);
  }
  if (input.assigneeId !== undefined && input.assigneeId !== t.assigneeId) {
    if (input.assigneeId) {
      const a = (
        await db.select({ role: users.role }).from(users).where(eq(users.id, input.assigneeId)).limit(1)
      )[0];
      if (a?.role !== 'admin')
        throw new HttpError(422, 'invalid_assignee', 'Atribua apenas a membros da equipe.');
    }
    patch.assigneeId = input.assigneeId;
    const n = await names(db, [input.assigneeId]);
    notes.push(
      input.assigneeId
        ? `Atribuído a ${n.get(input.assigneeId) ?? 'membro da equipe'}.`
        : 'Atribuição removida.',
    );
    if (input.assigneeId && t.status === 'aberto' && !input.status) patch.status = 'em_atendimento';
  }
  if (input.status && input.status !== t.status) {
    patch.status = input.status;
    patch.resolvedAt = input.status === 'resolvido' ? now : null;
    notes.push(`Status: ${STATUS_LABEL[input.status]}.`);
  }
  await db.update(supportTickets).set(patch).where(eq(supportTickets.id, id));
  for (const n of notes) await systemNote(db, id, n, staffId);
  await audit(db, {
    actorId: staffId,
    action: 'support.update',
    resourceType: 'support_ticket',
    resourceId: id,
  });
  return getTicket(db, staffId, id, true);
}

const PRIORITY_ORDER = sql`case ${supportTickets.priority} when 'alta' then 0 when 'media' then 1 else 2 end`;

/** "Atender próximo da fila": o mais prioritário e mais antigo sem responsável. */
export async function takeNext(db: Db, staffId: string): Promise<TicketDetailDto | null> {
  const next = (
    await db
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.status, 'aberto'), isNull(supportTickets.assigneeId)))
      .orderBy(PRIORITY_ORDER, asc(supportTickets.createdAt))
      .limit(1)
  )[0];
  if (!next) return null;
  return staffUpdate(db, staffId, next.id, { assigneeId: staffId, status: 'em_atendimento' });
}

export async function listTickets(
  db: Db,
  f: { status?: string; priority?: string; q?: string; limit?: number },
): Promise<TicketSummaryDto[]> {
  const conds = [];
  if (f.status === 'abertos') conds.push(inArray(supportTickets.status, OPEN));
  else if (f.status && (SUPPORT_STATUSES as readonly string[]).includes(f.status))
    conds.push(eq(supportTickets.status, f.status as SupportStatus));
  if (f.priority && (SUPPORT_PRIORITIES as readonly string[]).includes(f.priority))
    conds.push(eq(supportTickets.priority, f.priority as SupportPriority));
  if (f.q) {
    const num = Number(f.q.replace(/\D/g, ''));
    conds.push(
      num
        ? sql`(${supportTickets.number} = ${num} or ${supportTickets.subject} like ${`%${f.q}%`})`
        : sql`${supportTickets.subject} like ${`%${f.q}%`}`,
    );
  }
  const rows = await db
    .select()
    .from(supportTickets)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(supportTickets.lastActivityAt))
    .limit(f.limit ?? 100);
  const n = await names(
    db,
    rows.flatMap((r) => [r.userId, r.assigneeId]),
  );
  return rows.map((r) =>
    summary(r, {
      userName: r.userId ? n.get(r.userId) : null,
      assigneeName: r.assigneeId ? n.get(r.assigneeId) : null,
    }),
  );
}

// ---------------- Indicadores ----------------
async function team(db: Db): Promise<SupportTeamMember[]> {
  const admins = await db
    .select({ id: users.id, name: profiles.displayName })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.role, 'admin'));
  if (!admins.length) return [];
  const seen = await db
    .select({ userId: sessions.userId, last: max(sessions.lastSeenAt) })
    .from(sessions)
    .where(
      inArray(
        sessions.userId,
        admins.map((a) => a.id),
      ),
    )
    .groupBy(sessions.userId);
  const busy = await db
    .select({ a: supportTickets.assigneeId, n: sql<number>`count(*)` })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.status, 'em_atendimento'),
        inArray(
          supportTickets.assigneeId,
          admins.map((a) => a.id),
        ),
      ),
    )
    .groupBy(supportTickets.assigneeId);
  return admins.map((a) => {
    const last = seen.find((s) => s.userId === a.id)?.last ?? null;
    const online = !!last && Date.now() - Date.parse(last) < 15 * 60_000;
    const working = Number(busy.find((b) => b.a === a.id)?.n ?? 0) > 0;
    return {
      id: a.id,
      name: a.name ?? 'Equipe',
      status: online ? (working ? 'em_atendimento' : 'online') : 'ausente',
      lastSeenAt: last,
    };
  });
}

function pct(n: number, d: number): number | null {
  return d ? n / d : null;
}

async function rowsSince(db: Db, since: string) {
  return db.select().from(supportTickets).where(gte(supportTickets.createdAt, since));
}

/** SLA de primeira resposta: dentro da meta / chamados já respondidos ou já vencidos. */
function slaRate(rows: Row[]): number | null {
  const judged = rows.filter((r) => r.firstResponseAt || slaUsage(r) > 1);
  return pct(judged.filter((r) => slaUsage(r) <= 1).length, judged.length);
}

function avgFirstResponseMin(rows: Row[]): number | null {
  const r = rows.filter((x) => x.firstResponseAt);
  if (!r.length) return null;
  return Math.round(
    r.reduce((a, x) => a + (Date.parse(x.firstResponseAt!) - Date.parse(x.createdAt)), 0) / r.length / 60_000,
  );
}

function avgResolutionMin(rows: Row[]): number | null {
  const r = rows.filter((x) => x.resolvedAt);
  if (!r.length) return null;
  return Math.round(
    r.reduce((a, x) => a + (Date.parse(x.resolvedAt!) - Date.parse(x.createdAt)), 0) / r.length / 60_000,
  );
}

function csat(rows: Row[]) {
  const r = rows.filter((x) => x.rating);
  return {
    avg: r.length ? Math.round((r.reduce((a, x) => a + x.rating!, 0) / r.length) * 10) / 10 : null,
    count: r.length,
  };
}

const dayKey = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);
function lastDays(n: number): string[] {
  const today = todaySaoPaulo();
  return Array.from({ length: n }, (_, i) =>
    new Date(Date.parse(`${today}T12:00:00Z`) - (n - 1 - i) * DAY).toISOString().slice(0, 10),
  );
}

function byCategory(rows: Row[]) {
  return SUPPORT_CATEGORIES.map((c) => ({ category: c, count: rows.filter((r) => r.category === c).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
}

function slaByPriority(rows: Row[]) {
  return SUPPORT_PRIORITIES.map((p) => ({
    priority: p,
    rate: slaRate(rows.filter((r) => r.priority === p)),
  }));
}

/** Central de Atendimento do usuário: os próprios chamados + indicadores agregados da plataforma. */
export async function getUserOverview(db: Db, userId: string): Promise<SupportOverviewDto> {
  const now = Date.now();
  const since30 = new Date(now - 30 * DAY).toISOString();
  const since14 = new Date(now - 14 * DAY).toISOString();
  const all30 = await rowsSince(db, since30);
  const mine = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.userId, userId))
    .orderBy(desc(supportTickets.lastActivityAt));
  const last7 = (r: Row) => Date.parse(r.createdAt) >= now - 7 * DAY;
  const prev7 = (r: Row) =>
    Date.parse(r.createdAt) < now - 7 * DAY && Date.parse(r.createdAt) >= now - 14 * DAY;
  const resolvedIn = (r: Row, from: number, to: number) =>
    !!r.resolvedAt && Date.parse(r.resolvedAt) >= from && Date.parse(r.resolvedAt) < to;
  const days = lastDays(7);
  const all14 = all30.filter((r) => r.createdAt >= since14);
  const today = todaySaoPaulo();
  const todayRows = all30.filter((r) => dayKey(r.createdAt) === today);
  const respondedToday = Number(
    (
      await db
        .select({ n: sql<number>`count(distinct ${supportMessages.ticketId})` })
        .from(supportMessages)
        .where(
          and(
            eq(supportMessages.role, 'staff'),
            eq(supportMessages.internal, false),
            gte(supportMessages.createdAt, `${today}T03:00:00.000Z`),
          ),
        )
    )[0]?.n ?? 0,
  );
  const n = await names(
    db,
    mine.map((r) => r.assigneeId),
  );
  return {
    mine: {
      open: mine.filter((r) => r.status === 'aberto' || r.status === 'aguardando_usuario').length,
      inProgress: mine.filter((r) => r.status === 'em_atendimento').length,
      resolved7d: mine.filter((r) => resolvedIn(r, now - 7 * DAY, now)).length,
      resolvedPrev7d: mine.filter((r) => resolvedIn(r, now - 14 * DAY, now - 7 * DAY)).length,
      openedLast7d: mine.filter(last7).length,
      openedPrev7d: mine.filter(prev7).length,
      total: mine.length,
      tickets: mine
        .slice(0, 50)
        .map((r) => summary(r, { assigneeName: r.assigneeId ? n.get(r.assigneeId) : null })),
    },
    platform: {
      slaRate: slaRate(all30),
      slaRatePrev: slaRate(all30.filter((r) => r.createdAt < since14)),
      avgFirstResponseMin: avgFirstResponseMin(all14.filter((r) => Date.parse(r.createdAt) >= now - 7 * DAY)),
      avgFirstResponsePrevMin: avgFirstResponseMin(all14.filter(prev7)),
      csat: csat(all30),
      volume: days.map((d) => ({
        date: d,
        opened: all30.filter((r) => dayKey(r.createdAt) === d).length,
        resolved: all30.filter((r) => r.resolvedAt && dayKey(r.resolvedAt) === d).length,
        sla: slaRate(all30.filter((r) => dayKey(r.createdAt) === d)),
      })),
      byCategory: byCategory(all30),
      slaByPriority: slaByPriority(all30),
      today: {
        new: todayRows.length,
        responded: respondedToday,
        resolved: all30.filter((r) => r.resolvedAt && dayKey(r.resolvedAt) === today).length,
        inAnalysis: all30.filter((r) => r.status === 'em_atendimento').length,
      },
      total30d: all30.length,
      resolved30d: all30.filter((r) => r.status === 'resolvido').length,
      avgResolutionMin: avgResolutionMin(all30),
    },
    team: await team(db),
  };
}

/** Central de Operações (equipe): KPIs, status, SLA, atendentes, evolução, fila, atividades, alertas e resumo. */
export async function getStaffOverview(db: Db, rangeDays: 7 | 30 | 90): Promise<SupportStaffDto> {
  const now = Date.now();
  const since = new Date(now - rangeDays * DAY).toISOString();
  const prevSince = new Date(now - 2 * rangeDays * DAY).toISOString();
  const rows = await rowsSince(db, prevSince);
  const cur = rows.filter((r) => r.createdAt >= since);
  const prev = rows.filter((r) => r.createdAt < since);
  const openAll = await db.select().from(supportTickets).where(inArray(supportTickets.status, OPEN));
  const today = todaySaoPaulo();
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - DAY).toISOString().slice(0, 10);
  const resolvedOn = (d: string) => rows.filter((r) => r.resolvedAt && dayKey(r.resolvedAt) === d).length;
  const overdue = openAll.filter((r) => !r.firstResponseAt && slaUsage(r) > 1);
  const waiting48 = openAll.filter(
    (r) => r.status === 'aguardando_usuario' && now - Date.parse(r.lastActivityAt) > 2 * DAY,
  );
  const openReports = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(contentReports)
        .where(eq(contentReports.status, 'open'))
    )[0]?.n ?? 0,
  );
  const members = await team(db);
  const perf = members.map((m) => {
    const mine = cur.filter((r) => r.assigneeId === m.id);
    return {
      id: m.id,
      name: m.name,
      status: m.status,
      assigned: mine.length,
      resolved: mine.filter((r) => r.status === 'resolvido').length,
      slaRate: slaRate(mine),
      avgFirstResponseMin: avgFirstResponseMin(mine),
    };
  });
  const days = lastDays(Math.min(rangeDays, 30));
  const step = rangeDays === 90 ? 7 : 1;
  const buckets =
    step === 1
      ? days.map((d) => ({ label: d, from: d, to: d }))
      : Array.from({ length: 13 }, (_, i) => {
          const end = new Date(now - (12 - i) * 7 * DAY);
          const start = new Date(end.getTime() - 6 * DAY);
          return {
            label: dayKey(end.toISOString()),
            from: dayKey(start.toISOString()),
            to: dayKey(end.toISOString()),
          };
        });
  const inB = (iso: string | null, b: { from: string; to: string }) =>
    !!iso && dayKey(iso) >= b.from && dayKey(iso) <= b.to;
  const recentMsgs = await db
    .select({
      id: supportMessages.id,
      role: supportMessages.role,
      body: supportMessages.body,
      internal: supportMessages.internal,
      createdAt: supportMessages.createdAt,
      authorId: supportMessages.authorId,
      ticketId: supportMessages.ticketId,
      number: supportTickets.number,
      subject: supportTickets.subject,
    })
    .from(supportMessages)
    .innerJoin(supportTickets, eq(supportTickets.id, supportMessages.ticketId))
    .orderBy(desc(supportMessages.createdAt))
    .limit(8);
  const n = await names(
    db,
    recentMsgs.map((m) => m.authorId),
  );
  const resolvedCur = cur.filter((r) => r.status === 'resolvido').length;
  const resolutionTarget = cur.filter((r) => r.resolvedAt);
  const resolvedInTarget = resolutionTarget.filter(
    (r) => Date.parse(r.resolvedAt!) - Date.parse(r.createdAt) <= SLA_HOURS[r.priority].resolution * 3600_000,
  ).length;
  return {
    range: rangeDays,
    kpis: {
      open: openAll.filter((r) => r.status === 'aberto').length,
      inProgress: openAll.filter((r) => r.status === 'em_atendimento').length,
      waitingUser: openAll.filter((r) => r.status === 'aguardando_usuario').length,
      resolvedToday: resolvedOn(today),
      resolvedYesterday: resolvedOn(yesterday),
      overdue: overdue.length,
      avgFirstResponseMin: avgFirstResponseMin(cur),
      avgFirstResponsePrevMin: avgFirstResponseMin(prev),
      resolutionRate: pct(resolvedCur, cur.filter((r) => r.status !== 'cancelado').length),
      resolutionRatePrev: pct(
        prev.filter((r) => r.status === 'resolvido').length,
        prev.filter((r) => r.status !== 'cancelado').length,
      ),
      total: cur.length,
      totalPrev: prev.length,
      csat: csat(cur),
    },
    byStatus: SUPPORT_STATUSES.map((s) => ({
      status: s,
      count:
        s === 'aberto'
          ? cur.filter((r) => r.status === s && slaUsage(r) <= 1).length
          : cur.filter((r) => r.status === s).length,
    }))
      .concat([
        {
          status: 'atrasado' as never,
          count: cur.filter((r) => r.status === 'aberto' && slaUsage(r) > 1).length,
        },
      ])
      .filter((x) => x.count > 0),
    byPriority: SUPPORT_PRIORITIES.map((p) => ({
      priority: p,
      count: cur.filter((r) => r.priority === p).length,
    })),
    byCategory: byCategory(cur),
    sla: {
      firstResponse: slaRate(cur),
      resolution: pct(resolvedInTarget, resolutionTarget.length),
      overall: (() => {
        const a = slaRate(cur);
        const b = pct(resolvedInTarget, resolutionTarget.length);
        return a === null ? b : b === null ? a : (a + b) / 2;
      })(),
      targets: SLA_HOURS,
    },
    evolution: buckets.map((b) => ({
      date: b.label,
      opened: rows.filter((r) => inB(r.createdAt, b)).length,
      resolved: rows.filter((r) => inB(r.resolvedAt, b)).length,
      firstResponseMin: avgFirstResponseMin(rows.filter((r) => inB(r.createdAt, b))),
    })),
    team: perf,
    queue: (
      await db
        .select()
        .from(supportTickets)
        .where(inArray(supportTickets.status, ['aberto', 'em_atendimento']))
        .orderBy(PRIORITY_ORDER, asc(supportTickets.createdAt))
        .limit(10)
    ).map((r) => summary(r)),
    activities: recentMsgs.map((m) => ({
      id: m.id,
      ticketId: m.ticketId,
      code: ticketCode(m.number),
      subject: m.subject,
      kind:
        m.role === 'system' ? 'status' : m.internal ? 'nota' : m.role === 'staff' ? 'resposta' : 'mensagem',
      text:
        m.role === 'system'
          ? m.body
          : `${m.role === 'staff' ? (n.get(m.authorId ?? '') ?? 'Equipe') : 'Solicitante'}: ${m.body.slice(0, 80)}`,
      at: m.createdAt,
    })),
    alerts: [
      overdue.length
        ? {
            level: 'alta' as const,
            title: `${overdue.length} chamado(s) acima do SLA`,
            detail: 'Sem primeira resposta dentro da meta.',
          }
        : null,
      waiting48.length
        ? {
            level: 'media' as const,
            title: `${waiting48.length} chamado(s) aguardando o solicitante`,
            detail: 'Sem resposta há mais de 48 horas.',
          }
        : null,
      openReports
        ? {
            level: 'info' as const,
            title: `${openReports} relato(s) de erro de conteúdo em aberto`,
            detail: 'Veja em Painel Admin › Relatos de erro.',
          }
        : null,
    ].filter((x): x is NonNullable<typeof x> => !!x),
    summary: {
      total: cur.length,
      resolutionRate: pct(resolvedCur, cur.filter((r) => r.status !== 'cancelado').length),
      avgResolutionMin: avgResolutionMin(cur),
      activeAgents: members.filter((m) => m.status !== 'ausente').length,
      volumeChange: prev.length ? (cur.length - prev.length) / prev.length : null,
    },
  };
}

/** Os mais antigos sem resposta ainda (usado no e-mail diário e nos testes). */
export async function overdueTickets(db: Db) {
  const open = await db
    .select()
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.status, 'aberto'),
        isNull(supportTickets.firstResponseAt),
        lt(supportTickets.createdAt, nowIso()),
      ),
    );
  return open.filter((r) => slaUsage(r) > 1);
}

export const CATEGORY_TEXT = CATEGORY_LABEL;
export type { SupportCategory };
