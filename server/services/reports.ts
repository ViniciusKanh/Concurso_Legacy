/**
 * "Reportar erro" (aulas e questões) e o Revisor (IA).
 * - Questão reportada: o Revisor confere com a chave do próprio usuário. Se confirmar erro (gabarito errado
 *   ou questão ambígua), a questão é SUSPENSA (não entra em novas avaliações) e o relato fica "confirmado".
 * - Aula reportada: fica na fila do Painel Admin para revisão humana.
 * O relato do usuário é tratado como dado não confiável no prompt.
 */
import { and, count, desc, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { contentReports, lessons, questions, syllabusSubjects, users } from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { runGemini, aiErrorMessage } from '../ai/run.js';
import { buildRevisorPrompt, parseRevisor, REVISOR_PROMPT_VERSION } from '../ai/academia.js';
import { audit } from './audit.js';
import type { ReportDto } from '../../shared/api.js';
export type { ReportDto };

export const REPORT_CATEGORIES = [
  'gabarito',
  'conteudo_errado',
  'desatualizado',
  'ambiguo',
  'digitacao',
  'video',
  'outro',
] as const;

export const reportSchema = z.object({
  targetType: z.enum(['lesson', 'question']),
  targetId: z.string().min(8).max(64),
  category: z.enum(REPORT_CATEGORIES),
  message: z
    .string()
    .trim()
    .min(10, 'Descreva o problema (mín. 10 caracteres).')
    .max(1500, 'Máximo de 1500 caracteres.'),
});
export type ReportInput = z.infer<typeof reportSchema>;

export const adminReportSchema = z.object({
  action: z.enum(['resolve', 'reject', 'reactivate', 'set_answer']),
  correctIndex: z.number().int().min(0).max(4).optional(),
  note: z.string().trim().max(1000).optional(),
});

const toDto = (r: typeof contentReports.$inferSelect): ReportDto => {
  const review = r.reviewJson ? (JSON.parse(r.reviewJson) as Record<string, unknown>) : null;
  return {
    id: r.id,
    targetType: r.targetType,
    targetId: r.targetId,
    title: r.title,
    category: r.category,
    message: r.message,
    status: r.status,
    review: review && 'verdict' in review ? (review as ReportDto['review']) : null,
    reviewError: review && 'error' in review ? String(review.error) : null,
    adminNote: r.adminNote,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
  };
};

export async function createReport(
  db: Db,
  userId: string,
  input: ReportInput,
  fetchImpl: typeof fetch = fetch,
): Promise<ReportDto> {
  // Limite anti-abuso: 30 relatos por dia por usuário.
  const since = new Date(Date.now() - 86400_000).toISOString();
  const n = await db
    .select({ n: count() })
    .from(contentReports)
    .where(and(eq(contentReports.userId, userId), gte(contentReports.createdAt, since)));
  if ((n[0]?.n ?? 0) >= 30)
    throw new HttpError(429, 'rate_limited', 'Limite de 30 relatos por dia atingido.');

  let title: string;
  let q: typeof questions.$inferSelect | null = null;
  if (input.targetType === 'lesson') {
    const l = (
      await db
        .select({ title: lessons.title })
        .from(lessons)
        .where(and(eq(lessons.id, input.targetId), eq(lessons.ownerId, userId)))
        .limit(1)
    )[0];
    if (!l) throw notFound('Aula não encontrada.');
    title = `Aula: ${l.title}`;
  } else {
    q =
      (
        await db
          .select()
          .from(questions)
          .where(and(eq(questions.id, input.targetId), eq(questions.ownerId, userId)))
          .limit(1)
      )[0] ?? null;
    if (!q) throw notFound('Questão não encontrada.');
    title = `Questão: ${q.stem.slice(0, 120)}`;
  }
  const id = newId();
  await db.insert(contentReports).values({
    id,
    userId,
    targetType: input.targetType,
    targetId: input.targetId,
    title: title.slice(0, 200),
    category: input.category,
    message: input.message,
  });
  await audit(db, {
    actorId: userId,
    action: 'report.created',
    resourceType: input.targetType,
    resourceId: input.targetId,
  });
  if (q) await reviewQuestion(db, userId, id, q, input.message, fetchImpl);
  return getReport(db, userId, id);
}

async function reviewQuestion(
  db: Db,
  userId: string,
  reportId: string,
  q: typeof questions.$inferSelect,
  message: string,
  fetchImpl: typeof fetch,
) {
  const subject =
    (
      await db
        .select({ name: syllabusSubjects.name })
        .from(syllabusSubjects)
        .where(eq(syllabusSubjects.id, q.subjectId))
    )[0]?.name ?? '';
  try {
    const r = await runGemini(
      db,
      userId,
      'revisor',
      {
        turns: [
          {
            role: 'user',
            text: buildRevisorPrompt({
              subject,
              topic: q.topic,
              stem: q.stem,
              options: JSON.parse(q.optionsJson) as string[],
              correctIndex: q.correctIndex,
              explanation: q.explanation,
              report: message,
            }),
          },
        ],
        maxOutputTokens: 4096,
        temperature: 0,
        json: true,
        timeoutMs: 90_000,
      },
      fetchImpl,
    );
    const v = parseRevisor(r.text);
    // Só suspende com erro confirmado (gabarito diferente ou questão ambígua) e confiança não baixa.
    const wrong =
      v.confidence !== 'baixa' &&
      (v.verdict === 'ambigua' ||
        (v.verdict === 'incorreta' && v.correctIndex !== null && v.correctIndex !== q.correctIndex));
    await db
      .update(contentReports)
      .set({
        reviewJson: JSON.stringify({ ...v, model: r.model, promptVersion: REVISOR_PROMPT_VERSION }),
        status: wrong
          ? 'confirmed'
          : v.verdict === 'correta' && v.confidence === 'alta'
            ? 'rejected'
            : 'open',
      })
      .where(eq(contentReports.id, reportId));
    if (wrong) await db.update(questions).set({ status: 'suspended' }).where(eq(questions.id, q.id));
  } catch (err) {
    // Sem chave/limite/erro da IA: o relato continua na fila do administrador.
    await db
      .update(contentReports)
      .set({ reviewJson: JSON.stringify({ error: aiErrorMessage(err, 'Revisor indisponível.') }) })
      .where(eq(contentReports.id, reportId));
  }
}

export async function getReport(db: Db, userId: string, id: string): Promise<ReportDto> {
  const r = (
    await db
      .select()
      .from(contentReports)
      .where(and(eq(contentReports.id, id), eq(contentReports.userId, userId)))
      .limit(1)
  )[0];
  if (!r) throw notFound();
  return toDto(r);
}

export async function listMyReports(db: Db, userId: string): Promise<ReportDto[]> {
  const rows = await db
    .select()
    .from(contentReports)
    .where(eq(contentReports.userId, userId))
    .orderBy(desc(contentReports.createdAt))
    .limit(50);
  return rows.map(toDto);
}

export async function listReports(db: Db, status?: string): Promise<ReportDto[]> {
  const base = db
    .select({ r: contentReports, email: users.email, qStatus: questions.status })
    .from(contentReports)
    .leftJoin(users, eq(users.id, contentReports.userId))
    .leftJoin(
      questions,
      and(eq(contentReports.targetType, 'question'), eq(questions.id, contentReports.targetId)),
    );
  const rows = await (status ? base.where(eq(contentReports.status, status as 'open')) : base)
    .orderBy(desc(contentReports.createdAt))
    .limit(200);
  return rows.map((x) => ({ ...toDto(x.r), reporterEmail: x.email, questionStatus: x.qStatus ?? null }));
}

export async function actOnReport(
  db: Db,
  adminId: string,
  id: string,
  input: z.infer<typeof adminReportSchema>,
) {
  const r = (await db.select().from(contentReports).where(eq(contentReports.id, id)).limit(1))[0];
  if (!r) throw notFound();
  const now = nowIso();
  if (input.action === 'reactivate' || input.action === 'set_answer') {
    if (r.targetType !== 'question')
      throw new HttpError(422, 'invalid_action', 'Ação válida apenas para questões.');
    const q = (await db.select().from(questions).where(eq(questions.id, r.targetId)).limit(1))[0];
    if (!q) throw notFound('Questão não existe mais.');
    if (input.action === 'set_answer') {
      const n = (JSON.parse(q.optionsJson) as string[]).length;
      if (input.correctIndex === undefined || input.correctIndex >= n)
        throw new HttpError(422, 'invalid_answer', 'Alternativa inválida.');
      await db
        .update(questions)
        .set({
          correctIndex: input.correctIndex,
          status: 'active',
          explanation: `${q.explanation}\n\n[Gabarito corrigido pelo administrador após revisão.]`.slice(
            0,
            6000,
          ),
        })
        .where(eq(questions.id, q.id));
    } else await db.update(questions).set({ status: 'active' }).where(eq(questions.id, q.id));
  }
  await db
    .update(contentReports)
    .set({
      status: input.action === 'reject' ? 'rejected' : 'resolved',
      adminNote: input.note ?? r.adminNote,
      resolvedBy: adminId,
      resolvedAt: now,
    })
    .where(eq(contentReports.id, id));
  await audit(db, {
    actorId: adminId,
    action: `report.${input.action}`,
    resourceType: 'content_report',
    resourceId: id,
  });
  return (await listReports(db)).find((x) => x.id === id)!;
}
