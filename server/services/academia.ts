/**
 * Academia Legacy (12_ARQUITETURA_PEDAGOGICA.md / 13_GERACAO_DE_AULAS.md).
 * Edital aprovado → Disciplina → Módulos → Plano de aula → Aula (Professor) → Avaliação (Examinador).
 * Cada geração é uma etapa idempotente, reservada atomicamente e retomável (estado persistido).
 */
import { resolveYouTubeKey } from './ai-access.js';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  attemptAnswers,
  attempts,
  contests,
  courseModules,
  courseSubjects,
  flashcards,
  lessonProgress,
  lessons,
  lessonReadings,
  lessonVersions,
  lessonVideos,
  pastQuestions,
  positions,
  profiles,
  questions,
  syllabusSubjects,
  syllabusTopics,
} from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import {
  buildExaminadorPrompt,
  buildPedagogoPrompt,
  buildEstudioPrompt,
  buildProfessorPrompt,
  ESTUDIO_PROMPT_VERSION,
  EXAMINADOR_PROMPT_VERSION,
  parseEstudio,
  parseLessonContent,
  parseQuiz,
  parseStructure,
  PEDAGOGO_PROMPT_VERSION,
  PROFESSOR_PROMPT_VERSION,
  type CourseContext,
} from '../ai/academia.js';
import { aiErrorMessage, runGemini } from '../ai/run.js';
import { searchVideos, YouTubeError } from '../research/youtube.js';
import { searchWikipedia } from '../research/wikipedia.js';
import { recordUsage } from './usage.js';
import { audit } from './audit.js';
import { getProfile } from './profile.js';
import { todayInTimezone } from './time.js';
import { evaluateAchievements, grant } from './rewards.js';
import {
  LESSON_STEPS,
  LEVEL_LABEL,
  lessonContentSchema,
  type LessonLevel,
  planItemSchema,
  type LessonContent,
  type LessonStep,
  type PlanItem,
} from '../../shared/schemas/academia.js';
import type {
  AcademiaDto,
  CourseSubjectDto,
  LessonDto,
  LessonSummaryDto,
  LibraryDto,
  ModuleDto,
  RewardDto,
  SubjectCourseDto,
  VideoDto,
} from '../../shared/api.js';

import { reuseCandidates } from './course-reuse.js';

const STALE_MS = 6 * 60 * 1000;
export const QUIZ_SIZE = 10;
/** Etapas que concluem a aula (a avaliação é registrada à parte, na entrega). */
export const COMPLETION_STEPS: LessonStep[] = LESSON_STEPS.filter((s) => s !== 'avaliacao');

// Recompensas previstas (mostradas no plano de aula; concedidas em rewards.grant).
export const LESSON_REWARD = { xp: 100, coins: 20, crystals: 0 };
export const STEP_XP = 5;
export function assessmentReward(correct: number, total: number) {
  const high = total > 0 && correct / total >= 0.8;
  return { xp: correct * 10 + (high ? 50 : 0), coins: correct * 2, crystals: high ? 1 : 0 };
}

type SubjectRow = typeof syllabusSubjects.$inferSelect;
interface OwnedSubject {
  subject: SubjectRow;
  ctx: CourseContext;
  positionId: string;
}

export async function ownedSubject(db: Db, userId: string, subjectId: string): Promise<OwnedSubject> {
  const r = await db
    .select({
      s: syllabusSubjects,
      agency: contests.agency,
      board: contests.boardName,
      position: positions.name,
      level: positions.level,
      positionId: positions.id,
    })
    .from(syllabusSubjects)
    .innerJoin(positions, eq(positions.id, syllabusSubjects.positionId))
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(and(eq(syllabusSubjects.id, subjectId), eq(contests.ownerId, userId)))
    .limit(1);
  const row = r[0];
  if (!row) throw notFound('Disciplina não encontrada.');
  return {
    subject: row.s,
    positionId: row.positionId,
    ctx: {
      agency: row.agency,
      position: row.position,
      board: row.board,
      level: row.level,
      subject: row.s.name,
    },
  };
}

async function ownedLesson(db: Db, userId: string, lessonId: string) {
  const r = await db
    .select()
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), eq(lessons.ownerId, userId)))
    .limit(1);
  if (!r[0]) throw notFound('Aula não encontrada.');
  return r[0];
}

async function activePosition(db: Db, userId: string) {
  const p = await db
    .select({ id: profiles.activePositionId })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const pid = p[0]?.id;
  if (!pid) return null;
  const r = await db
    .select({
      id: positions.id,
      name: positions.name,
      agency: contests.agency,
      board: contests.boardName,
      examDate: positions.examDate,
    })
    .from(positions)
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(and(eq(positions.id, pid), eq(contests.ownerId, userId)))
    .limit(1);
  return r[0] ?? null;
}

const json = <T>(s: string | null | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};

// ---------------- Estatísticas por disciplina ----------------
async function subjectStats(db: Db, userId: string, subjects: SubjectRow[]): Promise<CourseSubjectDto[]> {
  if (!subjects.length) return [];
  const ids = subjects.map((s) => s.id);
  const cs = await db.select().from(courseSubjects).where(inArray(courseSubjects.subjectId, ids));
  const mods = await db
    .select({ id: courseModules.id, subjectId: courseModules.subjectId })
    .from(courseModules)
    .where(inArray(courseModules.subjectId, ids));
  const ls = await db
    .select({
      id: lessons.id,
      subjectId: lessons.subjectId,
      title: lessons.title,
      status: lessons.status,
      durationMin: lessons.durationMin,
      sortOrder: lessons.sortOrder,
      moduleId: lessons.moduleId,
    })
    .from(lessons)
    .where(inArray(lessons.subjectId, ids));
  const modOrder = new Map(
    (
      await db
        .select({ id: courseModules.id, o: courseModules.sortOrder })
        .from(courseModules)
        .where(inArray(courseModules.subjectId, ids))
    ).map((m) => [m.id, m.o]),
  );
  const prog = ls.length
    ? await db
        .select()
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.userId, userId),
            inArray(
              lessonProgress.lessonId,
              ls.map((l) => l.id),
            ),
          ),
        )
    : [];
  const doneSet = new Set(prog.filter((p) => p.completedAt).map((p) => p.lessonId));
  const lastAct = new Map<string, string>();
  for (const p of prog) {
    const sid = ls.find((l) => l.id === p.lessonId)?.subjectId;
    if (sid && (!lastAct.get(sid) || p.updatedAt > lastAct.get(sid)!)) lastAct.set(sid, p.updatedAt);
  }
  const bank = await db
    .select({ subjectId: questions.subjectId, n: sql<number>`count(*)` })
    .from(questions)
    .where(and(eq(questions.ownerId, userId), inArray(questions.subjectId, ids)))
    .groupBy(questions.subjectId);
  const ans = await db
    .select({ subjectId: questions.subjectId, correct: attemptAnswers.correct })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .innerJoin(questions, eq(questions.id, attemptAnswers.questionId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
        inArray(questions.subjectId, ids),
      ),
    );
  const topicCount = await db
    .select({ subjectId: syllabusTopics.subjectId, n: sql<number>`count(*)` })
    .from(syllabusTopics)
    .where(inArray(syllabusTopics.subjectId, ids))
    .groupBy(syllabusTopics.subjectId);

  return subjects.map((s) => {
    const c = cs.find((x) => x.subjectId === s.id);
    const sl = ls
      .filter((l) => l.subjectId === s.id)
      .sort(
        (a, b) =>
          (modOrder.get(a.moduleId) ?? 0) - (modOrder.get(b.moduleId) ?? 0) || a.sortOrder - b.sortOrder,
      );
    const sa = ans.filter((a) => a.subjectId === s.id);
    const done = sl.filter((l) => doneSet.has(l.id)).length;
    const next = sl.find((l) => !doneSet.has(l.id)) ?? null;
    const stale =
      c?.status === 'generating' && c.startedAt && Date.now() - Date.parse(c.startedAt) > STALE_MS;
    return {
      id: s.id,
      name: s.name,
      weight: s.weight,
      editalQuestions: s.questions,
      topics: Number(topicCount.find((t) => t.subjectId === s.id)?.n ?? 0),
      status: !c ? 'none' : stale ? 'failed' : c.status,
      error: stale ? 'A estruturação foi interrompida. Tente novamente.' : (c?.error ?? null),
      modules: mods.filter((m) => m.subjectId === s.id).length,
      lessons: sl.length,
      lessonsReady: sl.filter((l) => l.status === 'ready').length,
      lessonsDone: done,
      totalMinutes: sl.reduce((a, l) => a + l.durationMin, 0),
      bankQuestions: Number(bank.find((b) => b.subjectId === s.id)?.n ?? 0),
      answered: sa.length,
      accuracy: sa.length ? sa.filter((a) => a.correct).length / sa.length : null,
      progress: sl.length ? done / sl.length : null,
      nextLesson: next ? { id: next.id, title: next.title } : null,
      lastActivityAt: lastAct.get(s.id) ?? null,
    } satisfies CourseSubjectDto;
  });
}

export async function getAcademia(db: Db, userId: string): Promise<AcademiaDto> {
  const pos = await activePosition(db, userId);
  if (!pos) return { contest: null, subjects: [], plans: [] };
  const subjects = await db
    .select()
    .from(syllabusSubjects)
    .where(eq(syllabusSubjects.positionId, pos.id))
    .orderBy(asc(syllabusSubjects.sortOrder));
  const stats = await subjectStats(db, userId, subjects);
  // Disciplinas sem curso: oferece reaproveitar o curso equivalente de outro concurso (sem IA).
  const reuse = await reuseCandidates(
    db,
    userId,
    pos.id,
    stats.filter((s) => s.status === 'none').map((s) => ({ id: s.id, name: s.name })),
  );
  for (const s of stats) s.reuse = reuse.get(s.id) ?? null;
  const ids = subjects.map((s) => s.id);
  const ls = ids.length
    ? await db
        .select({
          id: lessons.id,
          title: lessons.title,
          subjectId: lessons.subjectId,
          moduleTitle: courseModules.title,
          moduleOrder: courseModules.sortOrder,
          sortOrder: lessons.sortOrder,
          durationMin: lessons.durationMin,
          status: lessons.status,
        })
        .from(lessons)
        .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
        .where(inArray(lessons.subjectId, ids))
    : [];
  const done = new Set(
    ls.length
      ? (
          await db
            .select({ id: lessonProgress.lessonId })
            .from(lessonProgress)
            .where(
              and(
                eq(lessonProgress.userId, userId),
                isNotNull(lessonProgress.completedAt),
                inArray(
                  lessonProgress.lessonId,
                  ls.map((l) => l.id),
                ),
              ),
            )
        ).map((r) => r.id)
      : [],
  );
  const order = new Map(subjects.map((s, i) => [s.id, i]));
  return {
    contest: { agency: pos.agency, positionName: pos.name, boardName: pos.board },
    subjects: stats,
    plans: ls
      .sort(
        (a, b) =>
          order.get(a.subjectId)! - order.get(b.subjectId)! ||
          a.moduleOrder - b.moduleOrder ||
          a.sortOrder - b.sortOrder,
      )
      .map((l) => ({
        lessonId: l.id,
        title: l.title,
        subjectId: l.subjectId,
        subjectName: subjects.find((s) => s.id === l.subjectId)!.name,
        moduleTitle: l.moduleTitle,
        durationMin: l.durationMin,
        status: l.status,
        done: done.has(l.id),
      })),
  };
}

export async function getSubjectCourse(db: Db, userId: string, subjectId: string): Promise<SubjectCourseDto> {
  const { subject, positionId } = await ownedSubject(db, userId, subjectId);
  const [stats] = await subjectStats(db, userId, [subject]);
  const mods = await db
    .select()
    .from(courseModules)
    .where(eq(courseModules.subjectId, subjectId))
    .orderBy(asc(courseModules.sortOrder));
  const ls = await db
    .select()
    .from(lessons)
    .where(eq(lessons.subjectId, subjectId))
    .orderBy(asc(lessons.sortOrder));
  const prog = ls.length
    ? await db
        .select()
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.userId, userId),
            inArray(
              lessonProgress.lessonId,
              ls.map((l) => l.id),
            ),
          ),
        )
    : [];
  const best = ls.length
    ? await db
        .select({ lessonId: attempts.lessonId, best: sql<number>`max(${attempts.scorePct})` })
        .from(attempts)
        .where(
          and(
            eq(attempts.userId, userId),
            eq(attempts.kind, 'licao'),
            isNotNull(attempts.submittedAt),
            inArray(
              attempts.lessonId,
              ls.map((l) => l.id),
            ),
          ),
        )
        .groupBy(attempts.lessonId)
    : [];
  const bank = ls.length
    ? await db
        .select({ lessonId: questions.lessonId, n: sql<number>`count(*)` })
        .from(questions)
        .where(
          inArray(
            questions.lessonId,
            ls.map((l) => l.id),
          ),
        )
        .groupBy(questions.lessonId)
    : [];
  const cs = (await db.select().from(courseSubjects).where(eq(courseSubjects.subjectId, subjectId)))[0];
  const topics = await db
    .select({ label: syllabusTopics.label, page: syllabusTopics.page })
    .from(syllabusTopics)
    .where(eq(syllabusTopics.subjectId, subjectId))
    .orderBy(asc(syllabusTopics.sortOrder));
  const pos = await db
    .select({ agency: contests.agency, name: positions.name, board: contests.boardName })
    .from(positions)
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(eq(positions.id, positionId))
    .limit(1);
  const modules: ModuleDto[] = mods.map((m) => {
    const ml: LessonSummaryDto[] = ls
      .filter((l) => l.moduleId === m.id)
      .map((l) => {
        const p = prog.find((x) => x.lessonId === l.id);
        const b = best.find((x) => x.lessonId === l.id);
        return {
          id: l.id,
          title: l.title,
          sortOrder: l.sortOrder,
          durationMin: l.durationMin,
          status: l.status,
          quizStatus: l.quizStatus,
          done: !!p?.completedAt,
          stepsDone: json<string[]>(p?.stepsJson, []).length,
          bestScore: b?.best ?? null,
        };
      });
    return {
      id: m.id,
      title: m.title,
      summary: m.summary,
      sortOrder: m.sortOrder,
      lessons: ml,
      progress: ml.length ? ml.filter((l) => l.done).length / ml.length : 0,
      minutes: ml.reduce((a, l) => a + l.durationMin, 0),
      bankQuestions: ml.reduce((a, l) => a + Number(bank.find((b) => b.lessonId === l.id)?.n ?? 0), 0),
    };
  });
  return {
    subject: stats!,
    modules,
    warnings: json<string[]>(cs?.warningsJson, []),
    topics,
    contest: pos[0] ? { agency: pos[0].agency, positionName: pos[0].name, boardName: pos[0].board } : null,
  };
}

// ---------------- Pedagogo: estrutura ----------------
export async function structureSubject(
  db: Db,
  userId: string,
  subjectId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SubjectCourseDto> {
  const { subject, ctx } = await ownedSubject(db, userId, subjectId);
  const now = nowIso();
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const existing = (await db.select().from(courseSubjects).where(eq(courseSubjects.subjectId, subjectId)))[0];
  if (existing) {
    const claimed = await db
      .update(courseSubjects)
      .set({ status: 'generating', startedAt: now, error: null, updatedAt: now })
      .where(
        and(
          eq(courseSubjects.subjectId, subjectId),
          or(
            eq(courseSubjects.status, 'failed'),
            and(eq(courseSubjects.status, 'generating'), lt(courseSubjects.startedAt, staleBefore)),
          ),
        ),
      )
      .returning({ id: courseSubjects.subjectId });
    if (!claimed.length) {
      if (existing.status === 'ready') return getSubjectCourse(db, userId, subjectId);
      throw new HttpError(409, 'already_processing', 'A estrutura deste curso já está sendo gerada.');
    }
  } else {
    const ins = await db
      .insert(courseSubjects)
      .values({ subjectId, ownerId: userId, status: 'generating', startedAt: now, updatedAt: now })
      .onConflictDoNothing()
      .returning({ id: courseSubjects.subjectId });
    if (!ins.length)
      throw new HttpError(409, 'already_processing', 'A estrutura deste curso já está sendo gerada.');
  }

  const topicRows = await db
    .select({ label: syllabusTopics.label })
    .from(syllabusTopics)
    .where(eq(syllabusTopics.subjectId, subjectId))
    .orderBy(asc(syllabusTopics.sortOrder));
  const topics = topicRows.length ? topicRows.map((t) => t.label) : [subject.name];
  try {
    const r = await runGemini(
      db,
      userId,
      'pedagogo',
      {
        turns: [{ role: 'user', text: buildPedagogoPrompt(ctx, topics) }],
        maxOutputTokens: 16_384,
        temperature: 0.3,
        json: true,
      },
      fetchImpl,
    );
    const st = parseStructure(r.text);
    const mods = st.modules
      .map((m) => ({ ...m, lessons: m.lessons.filter((l) => l.title) }))
      .filter((m) => m.title && m.lessons.length);
    if (!mods.length) throw new Error('A IA não devolveu módulos válidos para esta disciplina.');
    // Cobertura determinística: todo tópico do edital precisa estar em alguma aula.
    const covered = new Set<number>();
    for (const m of mods)
      for (const l of m.lessons) for (const t of l.topics) if (t >= 1 && t <= topics.length) covered.add(t);
    const missing = topics.map((_, i) => i + 1).filter((n) => !covered.has(n));
    const warnings: string[] = [];
    if (missing.length) {
      const extra = [];
      for (let i = 0; i < missing.length; i += 3) {
        const group = missing.slice(i, i + 3);
        extra.push({
          title: group
            .map((n) => topics[n - 1]!)
            .join('; ')
            .slice(0, 150),
          topics: group,
          objectives: group.map((n) => `Compreender e aplicar: ${topics[n - 1]}`.slice(0, 230)),
          prerequisites: [],
          durationMin: 45,
          plan: defaultPlan(45),
        });
      }
      mods.push({
        title: 'Tópicos complementares do edital',
        summary: 'Tópicos do programa que não couberam nos módulos anteriores.',
        lessons: extra,
      });
      warnings.push(
        `${missing.length} tópico(s) do edital foram agrupados no módulo "Tópicos complementares" para garantir a cobertura completa.`,
      );
    }
    const t = nowIso();
    await db.transaction(async (tx) => {
      // Estrutura anterior incompleta (falha) é descartada antes de gravar a nova.
      const oldLessons = (
        await tx.select({ id: lessons.id }).from(lessons).where(eq(lessons.subjectId, subjectId))
      ).map((x) => x.id);
      if (oldLessons.length) {
        await tx.delete(lessonProgress).where(inArray(lessonProgress.lessonId, oldLessons));
        await tx.delete(lessonVideos).where(inArray(lessonVideos.lessonId, oldLessons));
        await tx.delete(lessonReadings).where(inArray(lessonReadings.lessonId, oldLessons));
        await tx.delete(flashcards).where(inArray(flashcards.lessonId, oldLessons));
        await tx.update(questions).set({ lessonId: null }).where(inArray(questions.lessonId, oldLessons));
        await tx.update(attempts).set({ lessonId: null }).where(inArray(attempts.lessonId, oldLessons));
        await tx.delete(lessons).where(inArray(lessons.id, oldLessons));
      }
      await tx.delete(courseModules).where(eq(courseModules.subjectId, subjectId));
      for (const [mi, m] of mods.entries()) {
        const mid = newId();
        await tx.insert(courseModules).values({
          id: mid,
          ownerId: userId,
          subjectId,
          title: m.title,
          summary: m.summary || null,
          sortOrder: mi,
        });
        for (const [li, l] of m.lessons.entries()) {
          const plan = normalizePlan(l.plan, l.durationMin);
          await tx.insert(lessons).values({
            id: newId(),
            ownerId: userId,
            subjectId,
            moduleId: mid,
            sortOrder: li,
            title: l.title,
            topicsJson: JSON.stringify(
              [...new Set(l.topics)].filter((n) => n >= 1 && n <= topics.length).map((n) => topics[n - 1]!),
            ),
            objectivesJson: JSON.stringify(l.objectives.filter(Boolean)),
            prerequisitesJson: JSON.stringify(l.prerequisites.filter(Boolean)),
            planJson: JSON.stringify(plan),
            durationMin: plan.reduce((a, p) => a + p.minutes, 0),
            updatedAt: t,
          });
        }
      }
      await tx
        .update(courseSubjects)
        .set({
          status: 'ready',
          error: null,
          model: r.model,
          promptVersion: PEDAGOGO_PROMPT_VERSION,
          warningsJson: JSON.stringify(warnings),
          updatedAt: t,
        })
        .where(eq(courseSubjects.subjectId, subjectId));
    });
    await audit(db, {
      actorId: userId,
      action: 'course.structured',
      resourceType: 'subject',
      resourceId: subjectId,
    });
  } catch (err) {
    await db
      .update(courseSubjects)
      .set({
        status: 'failed',
        error: aiErrorMessage(err, 'Falha ao estruturar o curso.'),
        updatedAt: nowIso(),
      })
      .where(eq(courseSubjects.subjectId, subjectId));
  }
  return getSubjectCourse(db, userId, subjectId);
}

function defaultPlan(total: number): PlanItem[] {
  const parts: Array<[PlanItem['kind'], string, number]> = [
    ['introducao', 'Introdução e contextualização', 0.1],
    ['teoria', 'Conteúdo teórico', 0.4],
    ['exemplos', 'Exemplos e aplicações', 0.15],
    ['video', 'Videoaula recomendada', 0.15],
    ['exercicios', 'Exercícios guiados', 0.1],
    ['avaliacao', 'Avaliação da aula', 0.1],
  ];
  return parts.map(([kind, title, f]) => ({
    kind,
    title,
    description: '',
    minutes: Math.max(3, Math.round(total * f)),
  }));
}

function normalizePlan(plan: PlanItem[], duration: number): PlanItem[] {
  const valid = plan.map((p) => planItemSchema.parse(p)).filter((p) => p.title);
  return valid.length >= 3 ? valid : defaultPlan(duration);
}

// ---------------- Aula ----------------
export async function getLesson(db: Db, userId: string, lessonId: string): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  const { subject, positionId } = await ownedSubject(db, userId, l.subjectId);
  const mods = await db
    .select()
    .from(courseModules)
    .where(eq(courseModules.subjectId, l.subjectId))
    .orderBy(asc(courseModules.sortOrder));
  const all = await db
    .select({
      id: lessons.id,
      title: lessons.title,
      moduleId: lessons.moduleId,
      sortOrder: lessons.sortOrder,
      status: lessons.status,
    })
    .from(lessons)
    .where(eq(lessons.subjectId, l.subjectId));
  const ordered = mods.flatMap((m) =>
    all.filter((x) => x.moduleId === m.id).sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const prog = await db
    .select()
    .from(lessonProgress)
    .where(
      and(
        eq(lessonProgress.userId, userId),
        inArray(
          lessonProgress.lessonId,
          ordered.map((o) => o.id),
        ),
      ),
    );
  const done = new Set(prog.filter((p) => p.completedAt).map((p) => p.lessonId));
  const mine = prog.find((p) => p.lessonId === lessonId);
  const idx = ordered.findIndex((o) => o.id === lessonId);
  const videos = await db
    .select()
    .from(lessonVideos)
    .where(eq(lessonVideos.lessonId, lessonId))
    .orderBy(asc(lessonVideos.sortOrder));
  const qn = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(questions)
        .where(eq(questions.lessonId, lessonId))
    )[0]?.n ?? 0,
  );
  const lessonAttempts = await db
    .select({ id: attempts.id, scorePct: attempts.scorePct, submittedAt: attempts.submittedAt })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), eq(attempts.lessonId, lessonId), eq(attempts.kind, 'licao')));
  const best = lessonAttempts
    .filter((a) => a.submittedAt && a.scorePct !== null)
    .sort((a, b) => (b.scorePct ?? 0) - (a.scorePct ?? 0))[0];
  const open = lessonAttempts.find((a) => !a.submittedAt);
  const fc = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(and(eq(flashcards.userId, userId), eq(flashcards.lessonId, lessonId)))
    )[0]?.n ?? 0,
  );
  const prereqTitles = json<string[]>(l.prerequisitesJson, []);
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/^aula\s*\d+\s*[–—-]\s*/i, '')
      .trim();
  const prerequisiteLessons = ordered
    .slice(0, Math.max(0, idx))
    .filter((o) =>
      prereqTitles.some(
        (p) => norm(p) && (norm(o.title).includes(norm(p)) || norm(p).includes(norm(o.title))),
      ),
    )
    .map((o) => ({ id: o.id, title: o.title, done: done.has(o.id) }));
  const mod = mods.find((m) => m.id === l.moduleId)!;
  const modLessons = ordered.filter((o) => o.moduleId === l.moduleId);
  const stale =
    l.status === 'generating' && l.genStartedAt && Date.now() - Date.parse(l.genStartedAt) > STALE_MS;
  const quizStale =
    l.quizStatus === 'generating' && l.quizStartedAt && Date.now() - Date.parse(l.quizStartedAt) > STALE_MS;
  const content = l.contentJson ? lessonContentSchema.safeParse(JSON.parse(l.contentJson)) : null;
  const versions = (
    await db
      .select({
        version: lessonVersions.version,
        level: lessonVersions.level,
        createdAt: lessonVersions.createdAt,
      })
      .from(lessonVersions)
      .where(eq(lessonVersions.lessonId, lessonId))
      .orderBy(desc(lessonVersions.version))
  ).map((v) => ({ ...v, current: v.version === l.version }));
  const pos = await db
    .select({ agency: contests.agency, name: positions.name, board: contests.boardName })
    .from(positions)
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(eq(positions.id, positionId))
    .limit(1);
  const zero: RewardDto = { xp: 0, coins: 0, crystals: 0, achievements: [] };
  const ar = assessmentReward(QUIZ_SIZE, QUIZ_SIZE);
  return {
    id: l.id,
    subjectId: l.subjectId,
    subjectName: subject.name,
    moduleId: l.moduleId,
    moduleTitle: mod.title,
    moduleIndex: mods.indexOf(mod),
    lessonIndex: l.sortOrder,
    title: l.title,
    topics: json<string[]>(l.topicsJson, []),
    objectives: json<string[]>(l.objectivesJson, []),
    prerequisites: prereqTitles,
    prerequisiteLessons,
    plan: json<PlanItem[]>(l.planJson, []),
    durationMin: l.durationMin,
    status: stale ? 'failed' : l.status,
    error: stale ? 'A geração foi interrompida. Tente novamente.' : l.error,
    content: content?.success ? content.data : null,
    versions,
    hasStudio: !!(content?.success && (content.data.mindMap || content.data.infographic)),
    version: l.version,
    level: l.level,
    suggestedLevel: await suggestLevel(db, userId, l.subjectId).then((x) => ({
      level: x.level,
      reason: x.reason,
    })),
    readings: (
      await db
        .select()
        .from(lessonReadings)
        .where(eq(lessonReadings.lessonId, lessonId))
        .orderBy(asc(lessonReadings.sortOrder))
    ).map((r) => ({ title: r.title, extract: r.extract, url: r.url, source: r.source })),
    model: l.model,
    generatedAt: l.generatedAt,
    quizStatus: quizStale ? 'failed' : l.quizStatus,
    quizError: quizStale ? 'A geração da avaliação foi interrompida. Tente novamente.' : l.quizError,
    quizQuestions: qn,
    steps: json<LessonStep[]>(mine?.stepsJson, []),
    completedAt: mine?.completedAt ?? null,
    videos: videos.map(toVideo),
    modules: mods.map((m) => ({
      id: m.id,
      title: m.title,
      lessons: ordered
        .filter((o) => o.moduleId === m.id)
        .map((o) => ({
          id: o.id,
          title: o.title,
          done: done.has(o.id),
          status: o.status,
          current: o.id === lessonId,
        })),
    })),
    prevLessonId: idx > 0 ? ordered[idx - 1]!.id : null,
    nextLessonId: idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1]!.id : null,
    bestAttempt: best ? { id: best.id, scorePct: best.scorePct ?? 0 } : null,
    openAttemptId: open?.id ?? null,
    subjectProgress: ordered.length ? ordered.filter((o) => done.has(o.id)).length / ordered.length : 0,
    moduleProgress: modLessons.length
      ? modLessons.filter((o) => done.has(o.id)).length / modLessons.length
      : 0,
    flashcards: fc,
    rewards: {
      lesson: { ...zero, ...LESSON_REWARD, xp: LESSON_REWARD.xp + STEP_XP * COMPLETION_STEPS.length },
      assessment: { ...zero, ...ar },
    },
    contest: pos[0] ? { agency: pos[0].agency, positionName: pos[0].name, boardName: pos[0].board } : null,
  };
}

function toVideo(v: typeof lessonVideos.$inferSelect): VideoDto {
  return {
    videoId: v.videoId,
    title: v.title,
    channelTitle: v.channelTitle,
    durationSeconds: v.durationSeconds,
    publishedAt: v.publishedAt,
    thumbnailUrl: v.thumbnailUrl,
  };
}

async function lessonModuleTitle(db: Db, moduleId: string) {
  return (
    (await db.select({ t: courseModules.title }).from(courseModules).where(eq(courseModules.id, moduleId)))[0]
      ?.t ?? ''
  );
}

/** Professor: gera (ou regenera) o conteúdo completo da aula e os flashcards. */
export async function generateLesson(
  db: Db,
  userId: string,
  lessonId: string,
  fetchImpl: typeof fetch = fetch,
  requestedLevel?: LessonLevel,
): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  const { ctx } = await ownedSubject(db, userId, l.subjectId);
  const suggestion = await suggestLevel(db, userId, l.subjectId);
  const level = requestedLevel ?? suggestion.level;
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const claimed = await db
    .update(lessons)
    .set({ status: 'generating', genStartedAt: nowIso(), error: null, updatedAt: nowIso() })
    .where(
      and(
        eq(lessons.id, lessonId),
        or(
          inArray(lessons.status, ['planned', 'failed', 'ready']),
          and(eq(lessons.status, 'generating'), lt(lessons.genStartedAt, staleBefore)),
        ),
      ),
    )
    .returning({ id: lessons.id });
  if (!claimed.length) throw new HttpError(409, 'already_processing', 'Esta aula já está sendo gerada.');
  try {
    const r = await runGemini(
      db,
      userId,
      'professor',
      {
        turns: [
          {
            role: 'user',
            text: buildProfessorPrompt(ctx, {
              title: l.title,
              topics: json<string[]>(l.topicsJson, []),
              objectives: json<string[]>(l.objectivesJson, []),
              prerequisites: json<string[]>(l.prerequisitesJson, []),
              moduleTitle: await lessonModuleTitle(db, l.moduleId),
              level,
              learner: suggestion.learner,
            }),
          },
        ],
        maxOutputTokens: 49_152,
        temperature: 0.4,
        json: true,
      },
      fetchImpl,
    );
    let content: LessonContent;
    try {
      content = parseLessonContent(r.text);
    } catch (e) {
      throw new Error(
        r.finishReason === 'MAX_TOKENS'
          ? 'A aula ficou longa demais para uma única geração. Tente novamente.'
          : (e as Error).message,
        { cause: e },
      );
    }
    const profile = await getProfile(db, userId);
    const today = todayInTimezone(profile.timezone);
    await db.transaction(async (tx) => {
      await tx
        .update(lessons)
        .set({
          status: 'ready',
          contentJson: JSON.stringify(content),
          level,
          version: l.version + 1,
          model: r.model,
          promptVersion: PROFESSOR_PROMPT_VERSION,
          generatedAt: nowIso(),
          error: null,
          updatedAt: nowIso(),
        })
        .where(eq(lessons.id, lessonId));
      // Histórico: a versão anterior (se ainda não registrada) e a nova ficam salvas para sempre.
      if (l.contentJson)
        await tx
          .insert(lessonVersions)
          .values({
            id: newId(),
            lessonId,
            ownerId: userId,
            version: l.version,
            level: l.level,
            contentJson: l.contentJson,
            model: l.model,
            promptVersion: l.promptVersion,
          })
          .onConflictDoNothing();
      await tx
        .insert(lessonVersions)
        .values({
          id: newId(),
          lessonId,
          ownerId: userId,
          version: l.version + 1,
          level,
          contentJson: JSON.stringify(content),
          model: r.model,
          promptVersion: PROFESSOR_PROMPT_VERSION,
        })
        .onConflictDoUpdate({
          target: [lessonVersions.lessonId, lessonVersions.version],
          set: {
            contentJson: JSON.stringify(content),
            level,
            model: r.model,
            promptVersion: PROFESSOR_PROMPT_VERSION,
          },
        });
      await replaceNewFlashcards(tx, userId, lessonId, l.subjectId, content, today);
    });
    await audit(db, {
      actorId: userId,
      action: 'lesson.generated',
      resourceType: 'lesson',
      resourceId: lessonId,
    });
  } catch (err) {
    await db
      .update(lessons)
      .set({
        status: l.contentJson ? 'ready' : 'failed',
        error: aiErrorMessage(err, 'Falha ao gerar a aula.'),
        updatedAt: nowIso(),
      })
      .where(eq(lessons.id, lessonId));
  }
  return getLesson(db, userId, lessonId);
}

/** Cartões ainda não revisados são substituídos; os já revisados permanecem (histórico de memória). */
async function replaceNewFlashcards(
  tx: Db | Tx,
  userId: string,
  lessonId: string,
  subjectId: string,
  content: LessonContent,
  today: string,
) {
  await tx.delete(flashcards).where(and(eq(flashcards.lessonId, lessonId), eq(flashcards.reps, 0)));
  if (content.flashcards.length)
    await tx.insert(flashcards).values(
      content.flashcards.map((f) => ({
        id: newId(),
        userId,
        lessonId,
        subjectId,
        front: f.front,
        back: f.back,
        dueOn: today,
      })),
    );
}

/** Restaura uma versão salva da aula (sem IA). A versão atual continua no histórico. */
export async function restoreLessonVersion(
  db: Db,
  userId: string,
  lessonId: string,
  version: number,
): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  if (l.status === 'generating')
    throw new HttpError(409, 'already_processing', 'Aguarde a geração terminar.');
  const v = (
    await db
      .select()
      .from(lessonVersions)
      .where(and(eq(lessonVersions.lessonId, lessonId), eq(lessonVersions.version, version)))
      .limit(1)
  )[0];
  if (!v) throw notFound('Versão não encontrada.');
  const parsed = lessonContentSchema.safeParse(JSON.parse(v.contentJson));
  if (!parsed.success) throw new HttpError(422, 'invalid_version', 'Esta versão não pôde ser lida.');
  const today = todayInTimezone((await getProfile(db, userId)).timezone);
  await db.transaction(async (tx) => {
    await tx
      .update(lessons)
      .set({
        status: 'ready',
        contentJson: v.contentJson,
        level: v.level,
        version: v.version,
        model: v.model,
        promptVersion: v.promptVersion,
        error: null,
        updatedAt: nowIso(),
      })
      .where(eq(lessons.id, lessonId));
    await replaceNewFlashcards(tx, userId, lessonId, l.subjectId, parsed.data, today);
  });
  await audit(db, {
    actorId: userId,
    action: 'lesson.version_restored',
    resourceType: 'lesson',
    resourceId: lessonId,
  });
  return getLesson(db, userId, lessonId);
}

/**
 * Estúdio para aulas já escritas: mapa mental, infográfico, checkpoints, Feynman, mnemônicos e conexões,
 * gerados a partir do texto salvo (muito mais barato do que reescrever). Se já existir, nada é gerado.
 */
export async function generateStudio(
  db: Db,
  userId: string,
  lessonId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  if (l.status !== 'ready' || !l.contentJson)
    throw new HttpError(409, 'lesson_not_ready', 'Gere a aula antes de montar o Estúdio.');
  const cur = lessonContentSchema.parse(JSON.parse(l.contentJson));
  if (cur.mindMap && cur.infographic) return getLesson(db, userId, lessonId);
  const { ctx } = await ownedSubject(db, userId, l.subjectId);
  const r = await runGemini(
    db,
    userId,
    'professor',
    {
      turns: [{ role: 'user', text: buildEstudioPrompt(ctx, { title: l.title, content: cur }) }],
      maxOutputTokens: 12_288,
      temperature: 0.3,
      json: true,
    },
    fetchImpl,
  );
  let st;
  try {
    st = parseEstudio(r.text);
  } catch (e) {
    throw new HttpError(502, 'ai_invalid', (e as Error).message);
  }
  const merged: LessonContent = {
    ...cur,
    hook: cur.hook || st.hook,
    mnemonics: cur.mnemonics?.length ? cur.mnemonics : st.mnemonics,
    feynman: cur.feynman ?? st.feynman,
    connections: cur.connections?.length ? cur.connections : st.connections,
    mindMap: cur.mindMap ?? st.mindMap,
    infographic: cur.infographic ?? st.infographic,
    sections: cur.sections.map((sec, i) => {
      const cp = st.checkpoints.find((c) => c.section === i + 1);
      return sec.checkpoint || !cp
        ? sec
        : { ...sec, checkpoint: { question: cp.question, answer: cp.answer } };
    }),
  };
  // Concorrência: só grava se a aula não mudou de versão enquanto o Estúdio era gerado.
  const json = JSON.stringify(merged);
  await db.transaction(async (tx) => {
    const upd = await tx
      .update(lessons)
      .set({ contentJson: json, updatedAt: nowIso() })
      .where(and(eq(lessons.id, lessonId), eq(lessons.version, l.version)))
      .returning({ id: lessons.id });
    if (!upd.length) return;
    await tx
      .insert(lessonVersions)
      .values({
        id: newId(),
        lessonId,
        ownerId: userId,
        version: l.version,
        level: l.level,
        contentJson: json,
        model: l.model,
        promptVersion: `${l.promptVersion ?? ''}+${ESTUDIO_PROMPT_VERSION}`.slice(0, 80),
      })
      .onConflictDoUpdate({
        target: [lessonVersions.lessonId, lessonVersions.version],
        set: { contentJson: json },
      });
  });
  await audit(db, {
    actorId: userId,
    action: 'lesson.studio_generated',
    resourceType: 'lesson',
    resourceId: lessonId,
  });
  return getLesson(db, userId, lessonId);
}

/** Examinador: gera a avaliação da aula (gabarito fica somente no servidor). */
export async function generateQuiz(
  db: Db,
  userId: string,
  lessonId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  if (!l.contentJson) throw new HttpError(409, 'lesson_not_ready', 'Gere a aula antes da avaliação.');
  const { ctx } = await ownedSubject(db, userId, l.subjectId);
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const claimed = await db
    .update(lessons)
    .set({ quizStatus: 'generating', quizStartedAt: nowIso(), quizError: null, updatedAt: nowIso() })
    .where(
      and(
        eq(lessons.id, lessonId),
        or(
          inArray(lessons.quizStatus, ['none', 'failed', 'ready']),
          and(eq(lessons.quizStatus, 'generating'), lt(lessons.quizStartedAt, staleBefore)),
        ),
      ),
    )
    .returning({ id: lessons.id });
  if (!claimed.length) throw new HttpError(409, 'already_processing', 'A avaliação já está sendo gerada.');
  const content = lessonContentSchema.parse(JSON.parse(l.contentJson));
  const notes = [
    ...content.keyPoints,
    ...content.sections.map((s) => `${s.heading}: ${s.body.slice(0, 500)}`),
    ...content.summary,
    ...content.mistakes.map((m) => `Erro frequente: ${m}`),
  ].join('\n');
  try {
    const qs = await examine(
      db,
      userId,
      ctx,
      { title: l.title, topics: json<string[]>(l.topicsJson, []), notes },
      fetchImpl,
    );
    await db.transaction(async (tx) => {
      // Questões antigas da aula continuam no banco (histórico de respostas), mas saem da avaliação.
      await tx.update(questions).set({ lessonId: null }).where(eq(questions.lessonId, lessonId));
      await tx.insert(questions).values(
        qs.questions.map((q) => ({
          id: newId(),
          ownerId: userId,
          subjectId: l.subjectId,
          lessonId,
          topic: q.topic || null,
          stem: q.stem,
          optionsJson: JSON.stringify(q.options),
          correctIndex: q.correct,
          explanation: q.explanation,
          distractorsJson: JSON.stringify(q.distractors),
          examTip: q.tip || null,
          difficulty: q.difficulty,
          origin: 'inedita' as const,
          model: qs.model,
          promptVersion: EXAMINADOR_PROMPT_VERSION,
        })),
      );
      await tx
        .update(lessons)
        .set({ quizStatus: 'ready', quizError: null, updatedAt: nowIso() })
        .where(eq(lessons.id, lessonId));
    });
  } catch (err) {
    await db
      .update(lessons)
      .set({
        quizStatus: 'failed',
        quizError: aiErrorMessage(err, 'Falha ao gerar a avaliação.'),
        updatedAt: nowIso(),
      })
      .where(eq(lessons.id, lessonId));
  }
  return getLesson(db, userId, lessonId);
}

/** Chamada comum ao Examinador (avaliação de aula ou treino por disciplina). */
export async function examine(
  db: Db,
  userId: string,
  ctx: CourseContext,
  scope: { title: string; topics: string[]; notes: string },
  fetchImpl: typeof fetch = fetch,
) {
  const r = await runGemini(
    db,
    userId,
    'examinador',
    {
      turns: [{ role: 'user', text: buildExaminadorPrompt(ctx, scope, QUIZ_SIZE) }],
      maxOutputTokens: 24_576,
      temperature: 0.5,
      json: true,
    },
    fetchImpl,
  );
  const qs = parseQuiz(r.text);
  if (qs.length < 5)
    throw new Error(
      r.finishReason === 'MAX_TOKENS'
        ? 'As questões ficaram longas demais. Tente novamente.'
        : 'A IA devolveu poucas questões válidas. Tente novamente.',
    );
  return { questions: qs, model: r.model };
}

/** Curador: busca videoaulas reais na YouTube Data API (IDs e metadados verificados). */
export async function curateVideos(
  db: Db,
  userId: string,
  lessonId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  const { subject } = await ownedSubject(db, userId, l.subjectId);
  const { key, source } = await resolveYouTubeKey(db, userId);
  const keyTag = source === 'plataforma' ? 'chave-plataforma' : 'chave-usuario';
  const content = l.contentJson ? lessonContentSchema.safeParse(JSON.parse(l.contentJson)) : null;
  const q = (content?.success && content.data.videoQuery) || `${l.title} ${subject.name} concurso`;
  const t0 = Date.now();
  try {
    const { results } = await searchVideos(key, q, { maxResults: 10, embeddableOnly: true }, fetchImpl);
    await recordUsage(db, {
      userId,
      provider: 'youtube',
      operation: 'search.curador',
      model: keyTag,
      quotaUnits: 101,
      status: 'ok',
      latencyMs: Date.now() - t0,
    });
    const picked = results
      .filter((v) => v.embeddable !== false && v.privacyStatus !== 'private')
      .filter(
        (v) => v.durationSeconds === null || (v.durationSeconds >= 180 && v.durationSeconds <= 3 * 3600),
      )
      .slice(0, 4);
    await db.transaction(async (tx) => {
      await tx.delete(lessonVideos).where(eq(lessonVideos.lessonId, lessonId));
      if (picked.length)
        await tx.insert(lessonVideos).values(
          picked.map((v, i) => ({
            id: newId(),
            lessonId,
            videoId: v.videoId,
            title: v.title.slice(0, 300),
            channelTitle: v.channelTitle.slice(0, 200),
            durationSeconds: v.durationSeconds,
            publishedAt: v.publishedAt,
            thumbnailUrl: v.thumbnailUrl,
            sortOrder: i,
          })),
        );
    });
  } catch (err) {
    await recordUsage(db, {
      userId,
      provider: 'youtube',
      operation: 'search.curador',
      model: keyTag,
      status: 'error',
      errorCode: err instanceof YouTubeError ? err.code : 'internal',
      latencyMs: Date.now() - t0,
    });
    if (err instanceof YouTubeError) throw new HttpError(502, 'youtube_error', err.message);
    throw err;
  }
  return getLesson(db, userId, lessonId);
}

// ---------------- Progresso ----------------
export async function markStep(
  db: Db,
  userId: string,
  lessonId: string,
  step: LessonStep,
): Promise<LessonDto & { reward: RewardDto }> {
  const l = await ownedLesson(db, userId, lessonId);
  if (l.status !== 'ready' && step !== 'avaliacao')
    throw new HttpError(409, 'lesson_not_ready', 'Gere a aula antes de registrar o progresso.');
  const reward = await recordStep(db, userId, lessonId, step);
  return { ...(await getLesson(db, userId, lessonId)), reward };
}

export async function recordStep(
  db: Db,
  userId: string,
  lessonId: string,
  step: LessonStep,
): Promise<RewardDto> {
  const now = nowIso();
  const cur = (
    await db
      .select()
      .from(lessonProgress)
      .where(and(eq(lessonProgress.userId, userId), eq(lessonProgress.lessonId, lessonId)))
  )[0];
  const steps = new Set(json<LessonStep[]>(cur?.stepsJson, []));
  steps.add(step);
  const list = LESSON_STEPS.filter((s) => steps.has(s));
  const completes = !cur?.completedAt && COMPLETION_STEPS.every((s) => steps.has(s));
  await db
    .insert(lessonProgress)
    .values({
      userId,
      lessonId,
      stepsJson: JSON.stringify(list),
      completedAt: completes ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [lessonProgress.userId, lessonProgress.lessonId],
      set: { stepsJson: JSON.stringify(list), updatedAt: now, ...(completes ? { completedAt: now } : {}) },
    });
  const total: RewardDto = { xp: 0, coins: 0, crystals: 0, achievements: [] };
  if (step !== 'avaliacao') {
    const g = await grant(db, userId, {
      kind: 'lesson_step',
      resourceType: 'lesson',
      resourceId: lessonId,
      dedupeKey: `lesson_step:${lessonId}:${step}`,
      xp: STEP_XP,
    });
    total.xp += g.xp;
  }
  if (completes) {
    const g = await grant(db, userId, {
      kind: 'lesson_completed',
      resourceType: 'lesson',
      resourceId: lessonId,
      dedupeKey: `lesson_completed:${lessonId}`,
      ...LESSON_REWARD,
    });
    total.xp += g.xp;
    total.coins += g.coins;
  }
  total.achievements = await evaluateAchievements(db, userId);
  return total;
}

// ---------------- Biblioteca ----------------
export async function getLibrary(db: Db, userId: string): Promise<LibraryDto> {
  const ls = await db
    .select({
      id: lessons.id,
      title: lessons.title,
      subjectName: syllabusSubjects.name,
      contentJson: lessons.contentJson,
      generatedAt: lessons.generatedAt,
    })
    .from(lessons)
    .innerJoin(syllabusSubjects, eq(syllabusSubjects.id, lessons.subjectId))
    .where(and(eq(lessons.ownerId, userId), isNotNull(lessons.contentJson)))
    .orderBy(asc(syllabusSubjects.sortOrder), asc(lessons.title));
  const vids = ls.length
    ? await db
        .select()
        .from(lessonVideos)
        .where(
          inArray(
            lessonVideos.lessonId,
            ls.map((l) => l.id),
          ),
        )
    : [];
  const fc = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(eq(flashcards.userId, userId))
    )[0]?.n ?? 0,
  );
  const summaries: LibraryDto['summaries'] = [];
  const references: LibraryDto['references'] = [];
  for (const l of ls) {
    const c = lessonContentSchema.safeParse(json(l.contentJson, {}));
    if (!c.success) continue;
    summaries.push({
      lessonId: l.id,
      title: l.title,
      subjectName: l.subjectName,
      points: c.data.summary,
      generatedAt: l.generatedAt,
    });
    for (const r of c.data.references)
      references.push({
        title: r.title,
        detail: r.detail,
        lessonId: l.id,
        lessonTitle: l.title,
        subjectName: l.subjectName,
      });
  }
  // Baralhos de flashcards por aula (total e devidos até hoje).
  const today = new Date().toISOString().slice(0, 10);
  const deckRows = await db
    .select({
      lessonId: flashcards.lessonId,
      n: sql<number>`count(*)`,
      due: sql<number>`sum(case when ${flashcards.dueOn} <= ${today} then 1 else 0 end)`,
    })
    .from(flashcards)
    .where(eq(flashcards.userId, userId))
    .groupBy(flashcards.lessonId);
  const allLessons = deckRows.length
    ? await db
        .select({ id: lessons.id, title: lessons.title, subjectName: syllabusSubjects.name })
        .from(lessons)
        .innerJoin(syllabusSubjects, eq(syllabusSubjects.id, lessons.subjectId))
        .where(
          inArray(
            lessons.id,
            deckRows.map((r) => r.lessonId),
          ),
        )
    : [];
  return {
    videos: vids.map((v) => {
      const l = ls.find((x) => x.id === v.lessonId)!;
      return { ...toVideo(v), lessonId: v.lessonId, lessonTitle: l.title, subjectName: l.subjectName };
    }),
    summaries,
    references,
    flashcards: fc,
    decks: deckRows.map((r) => {
      const l = allLessons.find((x) => x.id === r.lessonId);
      return {
        lessonId: r.lessonId,
        lessonTitle: l?.title ?? 'Aula',
        subjectName: l?.subjectName ?? '',
        cards: Number(r.n),
        due: Number(r.due ?? 0),
      };
    }),
  };
}

/** Lições ainda sem conteúdo (para orquestração em lote na Forja). */
export async function pendingLessons(db: Db, userId: string, subjectId: string) {
  await ownedSubject(db, userId, subjectId);
  return db
    .select({ id: lessons.id })
    .from(lessons)
    .where(and(eq(lessons.subjectId, subjectId), isNull(lessons.contentJson)));
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
/**
 * Remove explicitamente os dados de curso das disciplinas (não depende de ON DELETE CASCADE,
 * que exige PRAGMA foreign_keys na conexão). O histórico das tentativas permanece (sem vínculo).
 */
export async function purgeSubjects(tx: Db | Tx, subjectIds: string[]): Promise<void> {
  if (!subjectIds.length) return;
  const ls = (
    await tx.select({ id: lessons.id }).from(lessons).where(inArray(lessons.subjectId, subjectIds))
  ).map((l) => l.id);
  const qs = (
    await tx.select({ id: questions.id }).from(questions).where(inArray(questions.subjectId, subjectIds))
  ).map((q) => q.id);
  if (ls.length) {
    await tx.delete(lessonProgress).where(inArray(lessonProgress.lessonId, ls));
    await tx.delete(lessonVideos).where(inArray(lessonVideos.lessonId, ls));
    await tx.delete(lessonReadings).where(inArray(lessonReadings.lessonId, ls));
    await tx.update(attempts).set({ lessonId: null }).where(inArray(attempts.lessonId, ls));
  }
  await tx.delete(flashcards).where(inArray(flashcards.subjectId, subjectIds));
  await tx.update(pastQuestions).set({ subjectId: null }).where(inArray(pastQuestions.subjectId, subjectIds));
  if (qs.length) {
    await tx.delete(attemptAnswers).where(inArray(attemptAnswers.questionId, qs));
    await tx.delete(questions).where(inArray(questions.id, qs));
  }
  await tx.update(attempts).set({ subjectId: null }).where(inArray(attempts.subjectId, subjectIds));
  await tx.delete(lessons).where(inArray(lessons.subjectId, subjectIds));
  await tx.delete(courseModules).where(inArray(courseModules.subjectId, subjectIds));
  await tx.delete(courseSubjects).where(inArray(courseSubjects.subjectId, subjectIds));
}

/**
 * Nível sugerido para a aula: começa pela experiência declarada no diagnóstico e é ajustado pelo
 * desempenho real na disciplina (com ao menos 10 questões respondidas).
 */
export async function suggestLevel(
  db: Db,
  userId: string,
  subjectId: string,
): Promise<{ level: LessonLevel; reason: string; learner: string }> {
  const profile = await getProfile(db, userId);
  const ans = await db
    .select({ correct: attemptAnswers.correct })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .innerJoin(questions, eq(questions.id, attemptAnswers.questionId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
        eq(questions.subjectId, subjectId),
      ),
    );
  const acc = ans.length ? ans.filter((a) => a.correct).length / ans.length : null;
  let level: LessonLevel =
    profile.experience === 'iniciante' || !profile.experience
      ? 'basico'
      : profile.experience === 'aprovado_anterior'
        ? 'avancado'
        : 'intermediario';
  let reason = 'pelo seu diagnóstico inicial';
  if (acc !== null && ans.length >= 10) {
    level = acc >= 0.8 ? 'avancado' : acc < 0.5 ? 'basico' : 'intermediario';
    reason = `pelos seus ${Math.round(acc * 100)}% de acerto em ${ans.length} questões da disciplina`;
  }
  const learner = [
    profile.education ? `escolaridade: ${profile.education}` : '',
    profile.experience ? `experiência: ${profile.experience}` : '',
    acc !== null
      ? `acerto na disciplina: ${Math.round(acc * 100)}% em ${ans.length} questões`
      : 'sem questões respondidas na disciplina',
  ]
    .filter(Boolean)
    .join('; ');
  return { level, reason: `${LEVEL_LABEL[level]} ${reason}`, learner };
}

/** Leitura complementar (Wikipédia, API pública e gratuita). Falhas não afetam a aula. */
export async function curateReadings(
  db: Db,
  userId: string,
  lessonId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LessonDto> {
  const l = await ownedLesson(db, userId, lessonId);
  const { subject } = await ownedSubject(db, userId, l.subjectId);
  const topics = json<string[]>(l.topicsJson, []);
  const q = `${topics[0] ?? l.title} ${/direito/i.test(subject.name) ? '' : subject.name}`.trim();
  const t0 = Date.now();
  const found = await searchWikipedia(q, 3, fetchImpl);
  await recordUsage(db, {
    userId,
    provider: 'wikipedia',
    operation: 'wikipedia.search',
    status: found.length ? 'ok' : 'error',
    latencyMs: Date.now() - t0,
  });
  if (found.length) {
    await db.transaction(async (tx) => {
      await tx.delete(lessonReadings).where(eq(lessonReadings.lessonId, lessonId));
      await tx.insert(lessonReadings).values(
        found.map((r, i) => ({
          id: newId(),
          lessonId,
          source: 'wikipedia' as const,
          title: r.title,
          extract: r.extract,
          url: r.url,
          sortOrder: i,
        })),
      );
    });
  }
  return getLesson(db, userId, lessonId);
}
