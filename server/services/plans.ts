/**
 * Plano de estudos aprovado e versionado (fase 0.4 do roadmap, D019).
 * - A proposta é calculada no servidor (nunca confiamos no cliente) pela mesma regra determinística do
 *   Planejador (shared/domain/plan.ts): nunca ultrapassa a disponibilidade informada.
 * - Modos: "edital" (questões × peso), "incidencia" (+ incidência histórica das provas analisadas) e
 *   "adaptativo" (+ desempenho real por disciplina e avanço no curso).
 * - Aprovar cria uma NOVA versão ativa e arquiva a anterior; o histórico nunca é reescrito.
 * - Replanejar só muda o que vem pela frente: o estudo já realizado continua registrado nos eventos.
 */
import { and, desc, eq, max } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { profiles, studyPlans } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { distribute, type PlannedSubject } from '../../shared/domain/plan.js';
import { getAcademia } from './academia.js';
import { getIncidence } from './provas.js';
import { getProfile } from './profile.js';
import { audit } from './audit.js';
import type { PlanDto, PlanModeId, PlansDto } from '../../shared/api.js';

export const PLAN_MODES = ['edital', 'incidencia', 'adaptativo'] as const;
export const approvePlanSchema = z.object({
  mode: z.enum(PLAN_MODES),
  note: z.string().trim().max(300).optional(),
});

const pct = (v: number) => `${Math.round(v * 100)}%`;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

async function activePositionId(db: Db, userId: string) {
  return (
    (await db.select({ id: profiles.activePositionId }).from(profiles).where(eq(profiles.userId, userId)))[0]
      ?.id ?? null
  );
}

/** Calcula a proposta do modo pedido (sem gravar). */
export async function proposePlan(db: Db, userId: string, mode: PlanModeId): Promise<PlanDto | null> {
  const [profile, academia] = await Promise.all([getProfile(db, userId), getAcademia(db, userId)]);
  const minutesByWeekday = profile.availability?.minutesByWeekday ?? [0, 0, 0, 0, 0, 0, 0];
  const weekly = minutesByWeekday.reduce((a, b) => a + b, 0);
  if (!academia.subjects.length || weekly <= 0) return null;
  const inc = mode === 'edital' ? null : await getIncidence(db, userId, {});
  const fromExams = inc?.source === 'provas';
  const reasons = new Map<string, string[]>();
  const subjects = academia.subjects.map((s) => {
    const r: string[] = [];
    r.push(`${s.editalQuestions ?? '?'} questão(ões) no edital${s.weight ? `, peso ${s.weight}` : ''}`);
    let factor = 1;
    if (fromExams) {
      const share = inc!.bySubject.find((b) => b.subjectId === s.id)?.share ?? 0;
      factor *= 1 + share * 5;
      r.push(`incidência histórica de ${pct(share)}`);
    }
    if (mode === 'adaptativo') {
      if (s.answered >= 5 && s.accuracy !== null) {
        const f = clamp(1 + (0.75 - s.accuracy) * 1.2, 0.7, 1.5);
        factor *= f;
        r.push(
          `acerto de ${pct(s.accuracy)} em ${s.answered} questões → ${f >= 1 ? '+' : ''}${pct(f - 1)} de tempo`,
        );
      } else r.push('ainda sem questões suficientes para ajustar pelo desempenho');
      if (s.progress !== null && s.progress >= 0.9) {
        factor *= 0.85;
        r.push(`curso ${pct(s.progress)} concluído → foco em revisão`);
      }
    }
    reasons.set(s.id, r);
    return {
      id: s.id,
      name: s.name,
      weight: (s.weight ?? 1) * factor,
      questions: s.editalQuestions,
      topics: s.topics,
    };
  });
  const planned = distribute(subjects, weekly);
  return {
    id: null,
    version: null,
    mode,
    status: 'proposal',
    weeklyMinutes: weekly,
    minutesByWeekday,
    approvedAt: null,
    archivedAt: null,
    note: null,
    basis: {
      exams: fromExams ? inc!.summary.exams : 0,
      incidenceUsed: fromExams,
      answers: academia.subjects.reduce((a, s) => a + s.answered, 0),
    },
    subjects: planned.map((p) => ({
      id: p.id,
      name: p.name,
      weeklyMinutes: p.weeklyMinutes,
      share: p.share,
      priority: p.priority,
      reasons: reasons.get(p.id) ?? [],
    })),
  };
}

const rowToDto = (r: typeof studyPlans.$inferSelect): PlanDto => {
  const j = JSON.parse(r.planJson) as Pick<PlanDto, 'subjects' | 'minutesByWeekday' | 'basis'>;
  return {
    id: r.id,
    version: r.version,
    mode: r.mode,
    status: r.status,
    weeklyMinutes: r.weeklyMinutes,
    minutesByWeekday: j.minutesByWeekday,
    approvedAt: r.approvedAt,
    archivedAt: r.archivedAt,
    note: r.note,
    basis: j.basis,
    subjects: j.subjects,
  };
};

export async function getPlans(db: Db, userId: string, mode: PlanModeId = 'adaptativo'): Promise<PlansDto> {
  const pid = await activePositionId(db, userId);
  if (!pid) return { active: null, history: [], proposal: null, stale: null };
  const rows = await db
    .select()
    .from(studyPlans)
    .where(and(eq(studyPlans.userId, userId), eq(studyPlans.positionId, pid)))
    .orderBy(desc(studyPlans.version))
    .limit(30);
  const active = rows.find((r) => r.status === 'active') ?? null;
  const proposal = await proposePlan(db, userId, mode);
  const activeDto = active ? rowToDto(active) : null;
  let stale: PlansDto['stale'] = null;
  if (activeDto && proposal) {
    const a = new Set(activeDto.subjects.map((s) => s.id));
    const b = new Set(proposal.subjects.map((s) => s.id));
    const subjectsChanged = a.size !== b.size || [...a].some((x) => !b.has(x));
    const availabilityChanged = activeDto.weeklyMinutes !== proposal.weeklyMinutes;
    if (subjectsChanged || availabilityChanged) stale = { subjectsChanged, availabilityChanged };
  }
  return {
    active: activeDto,
    history: rows.map((r) => ({
      id: r.id,
      version: r.version,
      mode: r.mode,
      status: r.status,
      weeklyMinutes: r.weeklyMinutes,
      approvedAt: r.approvedAt,
      archivedAt: r.archivedAt,
      note: r.note,
    })),
    proposal,
    stale,
  };
}

export async function approvePlan(
  db: Db,
  userId: string,
  input: z.infer<typeof approvePlanSchema>,
): Promise<PlansDto> {
  const pid = await activePositionId(db, userId);
  if (!pid) throw new HttpError(409, 'no_contest', 'Defina o concurso principal antes de aprovar um plano.');
  const proposal = await proposePlan(db, userId, input.mode);
  if (!proposal)
    throw new HttpError(
      409,
      'plan_incomplete',
      'Aprove o edital e informe sua disponibilidade antes de aprovar o plano.',
    );
  const now = nowIso();
  await db.transaction(async (tx) => {
    const v = await tx
      .select({ v: max(studyPlans.version) })
      .from(studyPlans)
      .where(and(eq(studyPlans.userId, userId), eq(studyPlans.positionId, pid)));
    await tx
      .update(studyPlans)
      .set({ status: 'archived', archivedAt: now })
      .where(
        and(eq(studyPlans.userId, userId), eq(studyPlans.positionId, pid), eq(studyPlans.status, 'active')),
      );
    await tx.insert(studyPlans).values({
      id: newId(),
      userId,
      positionId: pid,
      version: (v[0]?.v ?? 0) + 1,
      status: 'active',
      mode: input.mode,
      weeklyMinutes: proposal.weeklyMinutes,
      planJson: JSON.stringify({
        subjects: proposal.subjects,
        minutesByWeekday: proposal.minutesByWeekday,
        basis: proposal.basis,
      }),
      note: input.note ?? null,
      approvedAt: now,
    });
  });
  await audit(db, {
    actorId: userId,
    action: 'plan.approved',
    resourceType: 'study_plan',
    resourceId: pid,
    metadata: { mode: input.mode },
  });
  return getPlans(db, userId, input.mode);
}

/**
 * Distribuição em uso: a do plano ativo (fatias aprovadas aplicadas à disponibilidade atual, sem ultrapassá-la)
 * ou null quando não há plano aprovado para o concurso ativo.
 */
export async function activePlanned(
  db: Db,
  userId: string,
  weekly: number,
): Promise<PlannedSubject[] | null> {
  const pid = await activePositionId(db, userId);
  if (!pid) return null;
  const r = (
    await db
      .select()
      .from(studyPlans)
      .where(
        and(eq(studyPlans.userId, userId), eq(studyPlans.positionId, pid), eq(studyPlans.status, 'active')),
      )
      .limit(1)
  )[0];
  if (!r) return null;
  const p = rowToDto(r);
  return p.subjects.map((s) => ({
    id: s.id,
    name: s.name,
    weight: null,
    questions: null,
    topics: 0,
    share: s.share,
    weeklyMinutes: Math.floor((s.share * weekly) / 5) * 5,
    priority: s.priority,
  }));
}
