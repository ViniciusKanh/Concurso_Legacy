/**
 * Arena de Questões, Simulados e Bestiário (15_AVALIACOES_SIMULADOS.md).
 * - O gabarito nunca é enviado antes da entrega; a correção é determinística no servidor.
 * - O prazo é controlado pelo servidor (respostas após o fim do tempo são recusadas).
 * - Recompensas idempotentes: a avaliação de uma aula rende XP apenas na primeira entrega.
 */
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  attemptAnswers,
  attempts,
  courseModules,
  editais,
  lessonProgress,
  lessons,
  positions,
  profiles,
  questions,
  syllabusSubjects,
  syllabusTopics,
  contests,
} from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { answerHistory, evaluateAchievements, grant } from './rewards.js';
import { assessmentReward, examine, ownedSubject, QUIZ_SIZE, recordStep } from './academia.js';
import { extractionSchema } from '../../shared/schemas/edital.js';
import type {
  ArenaDto,
  AttemptDto,
  AttemptKind,
  AttemptSummaryDto,
  BestiaryDto,
  ResultDto,
  RewardDto,
  SimuladoSetupDto,
} from '../../shared/api.js';

const GRACE_MS = 15_000;
const SEC_PER_QUESTION_LESSON = 180;

type AttemptRow = typeof attempts.$inferSelect;
type QuestionRow = typeof questions.$inferSelect;

async function ownedAttempt(db: Db, userId: string, id: string): Promise<AttemptRow> {
  const r = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, id), eq(attempts.userId, userId)))
    .limit(1);
  if (!r[0]) throw notFound('Avaliação não encontrada.');
  return r[0];
}

const ids = (a: AttemptRow) => JSON.parse(a.questionIdsJson) as string[];
const deadlineOf = (a: AttemptRow) =>
  a.timeLimitSec ? new Date(Date.parse(a.startedAt) + a.timeLimitSec * 1000).toISOString() : null;

function summary(a: AttemptRow): AttemptSummaryDto {
  return {
    id: a.id,
    kind: a.kind,
    title: a.title,
    startedAt: a.startedAt,
    submittedAt: a.submittedAt,
    total: a.total,
    correct: a.correct,
    scorePct: a.scorePct,
  };
}

async function createAttempt(
  db: Db,
  userId: string,
  a: {
    kind: AttemptKind;
    title: string;
    questionIds: string[];
    lessonId?: string | null;
    subjectId?: string | null;
    timeLimitSec?: number | null;
    penalty?: boolean;
  },
): Promise<AttemptDto> {
  if (!a.questionIds.length)
    throw new HttpError(422, 'no_questions', 'Não há questões disponíveis para esta atividade.');
  const id = newId();
  await db.insert(attempts).values({
    id,
    userId,
    kind: a.kind,
    title: a.title,
    lessonId: a.lessonId ?? null,
    subjectId: a.subjectId ?? null,
    questionIdsJson: JSON.stringify(a.questionIds),
    timeLimitSec: a.timeLimitSec ?? null,
    penalty: a.penalty ?? false,
    startedAt: nowIso(),
    total: a.questionIds.length,
  });
  await db.insert(attemptAnswers).values(a.questionIds.map((q) => ({ attemptId: id, questionId: q })));
  return getAttempt(db, userId, id);
}

export async function getAttempt(db: Db, userId: string, id: string): Promise<AttemptDto> {
  const a = await ownedAttempt(db, userId, id);
  const qids = ids(a);
  const qs = await db.select().from(questions).where(inArray(questions.id, qids));
  const ans = await db.select().from(attemptAnswers).where(eq(attemptAnswers.attemptId, id));
  const subjectName = a.subjectId
    ? ((
        await db
          .select({ n: syllabusSubjects.name })
          .from(syllabusSubjects)
          .where(eq(syllabusSubjects.id, a.subjectId))
      )[0]?.n ?? null)
    : null;
  let rewardPreview: RewardDto | null = null;
  if (a.kind === 'licao' && a.lessonId) {
    const r = assessmentReward(a.total, a.total);
    rewardPreview = { ...r, achievements: [] };
  }
  return {
    id: a.id,
    kind: a.kind,
    title: a.title,
    lessonId: a.lessonId,
    subjectId: a.subjectId,
    subjectName,
    startedAt: a.startedAt,
    deadline: deadlineOf(a),
    serverNow: nowIso(),
    submittedAt: a.submittedAt,
    penalty: a.penalty,
    total: a.total,
    rewardPreview,
    // Sem gabarito, explicação ou comentários aqui (proteção contra vazamento antes da entrega).
    questions: qids
      .map((qid) => qs.find((q) => q.id === qid))
      .filter((q): q is QuestionRow => !!q)
      .map((q) => {
        const an = ans.find((x) => x.questionId === q.id);
        return {
          id: q.id,
          stem: q.stem,
          options: JSON.parse(q.optionsJson) as string[],
          topic: q.topic,
          difficulty: q.difficulty,
          origin: q.origin,
          sourceLabel: q.sourceLabel,
          chosenIndex: an?.chosenIndex ?? null,
          flagged: an?.flagged ?? false,
        };
      }),
  };
}

// ---------------- Início ----------------
export async function startLessonAttempt(db: Db, userId: string, lessonId: string): Promise<AttemptDto> {
  const l = (
    await db
      .select()
      .from(lessons)
      .where(and(eq(lessons.id, lessonId), eq(lessons.ownerId, userId)))
      .limit(1)
  )[0];
  if (!l) throw notFound('Aula não encontrada.');
  if (l.quizStatus !== 'ready')
    throw new HttpError(409, 'quiz_not_ready', 'A avaliação desta aula ainda não foi gerada.');
  const open = (
    await db
      .select()
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          eq(attempts.lessonId, lessonId),
          eq(attempts.kind, 'licao'),
          isNull(attempts.submittedAt),
        ),
      )
      .orderBy(desc(attempts.startedAt))
      .limit(1)
  )[0];
  if (open && (!deadlineOf(open) || Date.parse(deadlineOf(open)!) + GRACE_MS > Date.now()))
    return getAttempt(db, userId, open.id);
  const qs = await db
    .select({ id: questions.id })
    .from(questions)
    .where(and(eq(questions.lessonId, lessonId), eq(questions.status, 'active')))
    .orderBy(asc(questions.createdAt))
    .limit(QUIZ_SIZE);
  return createAttempt(db, userId, {
    kind: 'licao',
    title: `Avaliação: ${l.title}`,
    lessonId,
    subjectId: l.subjectId,
    questionIds: qs.map((q) => q.id),
    timeLimitSec: qs.length * SEC_PER_QUESTION_LESSON,
  });
}

/** Treino livre por disciplina: prioriza questões menos respondidas e as que você errou. */
export async function startPractice(
  db: Db,
  userId: string,
  subjectId: string,
  count: number,
): Promise<AttemptDto> {
  const { subject } = await ownedSubject(db, userId, subjectId);
  const pool = await db
    .select({ id: questions.id })
    .from(questions)
    .where(
      and(eq(questions.ownerId, userId), eq(questions.subjectId, subjectId), eq(questions.status, 'active')),
    );
  if (!pool.length)
    throw new HttpError(
      422,
      'no_questions',
      'Ainda não há questões desta disciplina. Gere um treino com o Examinador.',
    );
  const hist = await answerHistory(db, userId);
  const score = (id: string) => {
    const h = hist.get(id);
    if (!h) return 0; // nunca respondida
    return h[h.length - 1]!.correct ? 2 + h.length : 1; // errada por último vem antes das acertadas
  };
  const chosen = pool
    .map((p) => ({ id: p.id, s: score(p.id) + Math.random() * 0.5 }))
    .sort((a, b) => a.s - b.s)
    .slice(0, count)
    .map((p) => p.id);
  return createAttempt(db, userId, {
    kind: 'treino',
    title: `Treino: ${subject.name}`,
    subjectId,
    questionIds: chosen,
  });
}

/** Examinador gera 10 questões inéditas da disciplina (tópicos sorteados do edital). */
export async function generatePractice(
  db: Db,
  userId: string,
  subjectId: string,
  fetchImpl: typeof fetch = fetch,
) {
  const { subject, ctx } = await ownedSubject(db, userId, subjectId);
  const topics = (
    await db
      .select({ label: syllabusTopics.label })
      .from(syllabusTopics)
      .where(eq(syllabusTopics.subjectId, subjectId))
  ).map((t) => t.label);
  const sample = [...topics].sort(() => Math.random() - 0.5).slice(0, 6);
  const qs = await examine(
    db,
    userId,
    ctx,
    { title: `Treino de ${subject.name}`, topics: sample.length ? sample : [subject.name], notes: '' },
    fetchImpl,
  );
  await db.insert(questions).values(
    qs.questions.map((q) => ({
      id: newId(),
      ownerId: userId,
      subjectId,
      lessonId: null,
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
      promptVersion: 'examinador-v1',
    })),
  );
  return { created: qs.questions.length };
}

export async function startBestiary(db: Db, userId: string, subjectId?: string): Promise<AttemptDto> {
  const b = await getBestiary(db, userId);
  const items = b.items.filter((i) => !subjectId || i.subjectId === subjectId).slice(0, 20);
  if (!items.length) throw new HttpError(422, 'no_questions', 'Nenhum monstro no Bestiário para enfrentar.');
  const name = subjectId ? b.monsters.find((m) => m.subjectId === subjectId)?.subjectName : null;
  return createAttempt(db, userId, {
    kind: 'revisao',
    title: name ? `Bestiário: ${name}` : 'Bestiário de Erros',
    subjectId: subjectId ?? null,
    questionIds: items.map((i) => i.questionId),
  });
}

// ---------------- Simulados ----------------
async function primaryPosition(db: Db, userId: string) {
  const p = (
    await db.select({ id: profiles.activePositionId }).from(profiles).where(eq(profiles.userId, userId))
  )[0];
  if (!p?.id) return null;
  return (
    (
      await db
        .select({
          id: positions.id,
          name: positions.name,
          agency: contests.agency,
          board: contests.boardName,
        })
        .from(positions)
        .innerJoin(contests, eq(contests.id, positions.contestId))
        .where(and(eq(positions.id, p.id), eq(contests.ownerId, userId)))
    )[0] ?? null
  );
}

export async function getSimuladoSetup(db: Db, userId: string): Promise<SimuladoSetupDto> {
  const pos = await primaryPosition(db, userId);
  const history = (
    await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.userId, userId), eq(attempts.kind, 'simulado')))
      .orderBy(desc(attempts.startedAt))
      .limit(10)
  ).map(summary);
  if (!pos)
    return {
      contest: null,
      subjects: [],
      editalTotal: null,
      suggestedPenalty: false,
      penaltyNote: null,
      durationNote: null,
      bankTotal: 0,
      history,
    };
  const subs = await db
    .select()
    .from(syllabusSubjects)
    .where(eq(syllabusSubjects.positionId, pos.id))
    .orderBy(asc(syllabusSubjects.sortOrder));
  const bank = subs.length
    ? await db
        .select({ s: questions.subjectId, n: sql<number>`count(*)` })
        .from(questions)
        .where(
          and(
            eq(questions.ownerId, userId),
            inArray(
              questions.subjectId,
              subs.map((s) => s.id),
            ),
          ),
        )
        .groupBy(questions.subjectId)
    : [];
  const editalId = subs[0]?.editalId ?? null;
  let rules: Array<{ label: string; value: string }> = [];
  if (editalId) {
    const e = (
      await db.select({ j: editais.extractionJson }).from(editais).where(eq(editais.id, editalId))
    )[0];
    if (e?.j) {
      const ext = extractionSchema.safeParse(JSON.parse(e.j));
      if (ext.success) rules = ext.data.rules.map((r) => ({ label: r.label ?? '', value: r.value ?? '' }));
    }
  }
  const penaltyRule = rules.find((r) =>
    /anula|desconta|penaliz|errad[ao]s? .*(anul|desconta)/i.test(`${r.label} ${r.value}`),
  );
  const durationRule = rules.find((r) => /dura[cç][aã]o|horas|tempo de prova/i.test(`${r.label} ${r.value}`));
  const totalQ = subs.reduce((a, s) => a + (s.questions ?? 0), 0);
  return {
    contest: { agency: pos.agency, positionName: pos.name, boardName: pos.board },
    subjects: subs.map((s) => ({
      id: s.id,
      name: s.name,
      editalQuestions: s.questions,
      bank: Number(bank.find((b) => b.s === s.id)?.n ?? 0),
    })),
    editalTotal: totalQ > 0 ? totalQ : null,
    suggestedPenalty: !!penaltyRule,
    penaltyNote: penaltyRule ? `${penaltyRule.label}: ${penaltyRule.value}` : null,
    durationNote: durationRule ? `${durationRule.label}: ${durationRule.value}` : null,
    bankTotal: bank.reduce((a, b) => a + Number(b.n), 0),
    history,
  };
}

/** Distribuição proporcional ao número de questões do edital (maior resto), limitada ao banco disponível. */
export function allocate(
  subjects: Array<{ id: string; editalQuestions: number | null; bank: number }>,
  total: number,
): Map<string, number> {
  const usable = subjects.filter((s) => s.bank > 0);
  const out = new Map<string, number>(usable.map((s) => [s.id, 0]));
  let left = Math.min(
    total,
    usable.reduce((a, s) => a + s.bank, 0),
  );
  while (left > 0) {
    const open = usable.filter((s) => out.get(s.id)! < s.bank);
    if (!open.length) break;
    const w = open.map((s) => Math.max(1, s.editalQuestions ?? 1));
    const wsum = w.reduce((a, b) => a + b, 0);
    const quotas = open.map((s, i) => ({ s, q: (left * w[i]!) / wsum }));
    let given = 0;
    for (const { s, q } of quotas) {
      const add = Math.min(Math.floor(q), s.bank - out.get(s.id)!);
      out.set(s.id, out.get(s.id)! + add);
      given += add;
    }
    left -= given;
    if (left > 0) {
      const rem = quotas
        .filter(({ s }) => out.get(s.id)! < s.bank)
        .sort((a, b) => (b.q % 1) - (a.q % 1) || b.s.bank - a.s.bank);
      for (const { s } of rem) {
        if (left <= 0) break;
        out.set(s.id, out.get(s.id)! + 1);
        left--;
      }
    }
  }
  return out;
}

export async function startSimulado(
  db: Db,
  userId: string,
  input: { total: number; minutes: number; penalty: boolean; subjectIds?: string[] },
): Promise<AttemptDto> {
  const setup = await getSimuladoSetup(db, userId);
  if (!setup.contest)
    throw new HttpError(
      409,
      'no_contest',
      'Defina o concurso principal e aprove o edital antes do simulado.',
    );
  const subs = setup.subjects.filter((s) => !input.subjectIds?.length || input.subjectIds.includes(s.id));
  const alloc = allocate(subs, input.total);
  const chosen: string[] = [];
  for (const [sid, n] of alloc) {
    if (!n) continue;
    const pool = await db
      .select({ id: questions.id })
      .from(questions)
      .where(
        and(eq(questions.ownerId, userId), eq(questions.subjectId, sid), eq(questions.status, 'active')),
      );
    chosen.push(
      ...pool
        .sort(() => Math.random() - 0.5)
        .slice(0, n)
        .map((p) => p.id),
    );
  }
  if (chosen.length < 10)
    throw new HttpError(
      422,
      'bank_too_small',
      'Seu banco tem menos de 10 questões para estas disciplinas. Gere avaliações das aulas ou treinos na Arena primeiro.',
    );
  return createAttempt(db, userId, {
    kind: 'simulado',
    title: `Simulado — ${setup.contest.positionName}`,
    questionIds: chosen,
    timeLimitSec: input.minutes * 60,
    penalty: input.penalty,
  });
}

// ---------------- Respostas e entrega ----------------
export async function saveAnswer(
  db: Db,
  userId: string,
  id: string,
  input: { questionId: string; chosenIndex: number | null; flagged?: boolean },
): Promise<{ saved: true }> {
  const a = await ownedAttempt(db, userId, id);
  if (a.submittedAt) throw new HttpError(409, 'already_submitted', 'Esta avaliação já foi entregue.');
  const dl = deadlineOf(a);
  if (dl && Date.now() > Date.parse(dl) + GRACE_MS)
    throw new HttpError(409, 'time_over', 'O tempo terminou. Entregue a avaliação para ver o resultado.');
  if (!ids(a).includes(input.questionId)) throw notFound('Questão não pertence a esta avaliação.');
  await db
    .update(attemptAnswers)
    .set({
      chosenIndex: input.chosenIndex,
      ...(input.flagged !== undefined ? { flagged: input.flagged } : {}),
      answeredAt: nowIso(),
    })
    .where(and(eq(attemptAnswers.attemptId, id), eq(attemptAnswers.questionId, input.questionId)));
  return { saved: true };
}

export async function submitAttempt(db: Db, userId: string, id: string): Promise<ResultDto> {
  const a = await ownedAttempt(db, userId, id);
  if (a.submittedAt) return getResult(db, userId, id);
  const qs = await db
    .select()
    .from(questions)
    .where(inArray(questions.id, ids(a)));
  const ans = await db.select().from(attemptAnswers).where(eq(attemptAnswers.attemptId, id));
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  const now = nowIso();
  const dl = deadlineOf(a);
  const durationSec = Math.round(
    (Math.min(Date.now(), dl ? Date.parse(dl) : Date.now()) - Date.parse(a.startedAt)) / 1000,
  );
  // Reserva atômica da entrega (evita concessão dupla em cliques repetidos).
  const claimed = await db
    .update(attempts)
    .set({ submittedAt: now })
    .where(and(eq(attempts.id, id), isNull(attempts.submittedAt)))
    .returning({ id: attempts.id });
  if (!claimed.length) return getResult(db, userId, id);
  for (const an of ans) {
    const q = qs.find((x) => x.id === an.questionId);
    if (!q) continue;
    const ok = an.chosenIndex === null ? null : an.chosenIndex === q.correctIndex;
    if (ok === null) blank++;
    else if (ok) correct++;
    else wrong++;
    await db
      .update(attemptAnswers)
      .set({ correct: ok })
      .where(and(eq(attemptAnswers.attemptId, id), eq(attemptAnswers.questionId, an.questionId)));
  }
  const total = a.total;
  const scorePct = total ? correct / total : 0;
  const netScore = a.penalty ? correct - wrong : correct;

  // Recompensas (idempotentes) — nunca alteram a nota.
  let reward: RewardDto | null = null;
  let note: string | null = null;
  const base = { kind: 'attempt_submitted', resourceType: 'attempt', resourceId: id };
  if (a.kind === 'licao' && a.lessonId) {
    const r = assessmentReward(correct, total);
    const g = await grant(db, userId, { ...base, dedupeKey: `licao:${a.lessonId}`, ...r });
    if (!g.granted) {
      await grant(db, userId, { ...base, dedupeKey: `attempt:${id}` });
      note = 'A recompensa desta avaliação foi concedida na primeira entrega. Refazer serve para treinar.';
    } else reward = g;
    await recordStep(db, userId, a.lessonId, 'avaliacao');
  } else {
    const r =
      a.kind === 'simulado'
        ? {
            xp: correct * 5 + (scorePct >= 0.7 ? 100 : 0),
            coins: correct * 3,
            crystals: scorePct >= 0.7 ? 2 : 0,
          }
        : a.kind === 'revisao'
          ? { xp: correct * 4, coins: correct, crystals: 0 }
          : { xp: correct * 3, coins: correct, crystals: 0 };
    reward = await grant(db, userId, { ...base, dedupeKey: `attempt:${id}`, ...r });
  }
  await db
    .update(attempts)
    .set({
      durationSec,
      correct,
      wrong,
      blank,
      scorePct,
      netScore,
      rewardJson: JSON.stringify({ reward, note }),
    })
    .where(eq(attempts.id, id));
  const newAch = await evaluateAchievements(db, userId);
  if (reward) {
    reward = { ...reward, achievements: newAch };
    await db
      .update(attempts)
      .set({ rewardJson: JSON.stringify({ reward, note }) })
      .where(eq(attempts.id, id));
  }
  return getResult(db, userId, id);
}

export async function getResult(db: Db, userId: string, id: string): Promise<ResultDto> {
  const a = await ownedAttempt(db, userId, id);
  if (!a.submittedAt) throw new HttpError(409, 'not_submitted', 'Entregue a avaliação para ver a correção.');
  const qids = ids(a);
  const qs = await db.select().from(questions).where(inArray(questions.id, qids));
  const ans = await db.select().from(attemptAnswers).where(eq(attemptAnswers.attemptId, id));
  const subs = qs.length
    ? await db
        .select({ id: syllabusSubjects.id, name: syllabusSubjects.name })
        .from(syllabusSubjects)
        .where(inArray(syllabusSubjects.id, [...new Set(qs.map((q) => q.subjectId))]))
    : [];
  const sname = (sid: string) => subs.find((s) => s.id === sid)?.name ?? '—';
  const rows = qids
    .map((qid) => qs.find((q) => q.id === qid))
    .filter((q): q is QuestionRow => !!q)
    .map((q) => {
      const an = ans.find((x) => x.questionId === q.id);
      return {
        id: q.id,
        stem: q.stem,
        options: JSON.parse(q.optionsJson) as string[],
        topic: q.topic,
        difficulty: q.difficulty,
        origin: q.origin,
        sourceLabel: q.sourceLabel,
        suspended: q.status === 'suspended',
        chosenIndex: an?.chosenIndex ?? null,
        flagged: an?.flagged ?? false,
        correctIndex: q.correctIndex,
        correct: an?.correct ?? null,
        explanation: q.explanation,
        distractors: JSON.parse(q.distractorsJson) as string[],
        tip: q.examTip,
        subjectName: sname(q.subjectId),
        subjectId: q.subjectId,
        lessonId: q.lessonId,
      };
    });
  const group = <K extends string>(key: (r: (typeof rows)[number]) => K) => {
    const m = new Map<K, { correct: number; total: number }>();
    for (const r of rows) {
      const k = key(r);
      const v = m.get(k) ?? { correct: 0, total: 0 };
      v.total++;
      if (r.correct) v.correct++;
      m.set(k, v);
    }
    return m;
  };
  const byTopic = [...group((r) => r.topic ?? 'Geral')].map(([topic, v]) => ({ topic, ...v }));
  const byDifficulty = (['facil', 'media', 'dificil'] as const)
    .map((d) => ({ difficulty: d, ...(group((r) => r.difficulty).get(d) ?? { correct: 0, total: 0 }) }))
    .filter((d) => d.total > 0);
  const bySubject = [...group((r) => r.subjectId)].map(([sid, v]) => ({
    subjectId: sid,
    name: sname(sid),
    ...v,
  }));

  let lesson: ResultDto['lesson'] = null;
  let subject: ResultDto['subject'] = null;
  let nextLesson: ResultDto['nextLesson'] = null;
  const sid = a.subjectId ?? (bySubject.length === 1 ? bySubject[0]!.subjectId : null);
  if (sid) {
    const all = await db
      .select({
        id: lessons.id,
        title: lessons.title,
        moduleId: lessons.moduleId,
        sortOrder: lessons.sortOrder,
        moduleTitle: courseModules.title,
        mo: courseModules.sortOrder,
      })
      .from(lessons)
      .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
      .where(eq(lessons.subjectId, sid));
    all.sort((x, y) => x.mo - y.mo || x.sortOrder - y.sortOrder);
    const done = new Set(
      all.length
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
                    all.map((x) => x.id),
                  ),
                ),
              )
          ).map((r) => r.id)
        : [],
    );
    const scores = await db
      .select({ s: attempts.scorePct })
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          eq(attempts.subjectId, sid),
          eq(attempts.kind, 'licao'),
          isNotNull(attempts.submittedAt),
        ),
      );
    subject = {
      id: sid,
      name: sname(sid),
      lessonsDone: done.size,
      lessonsTotal: all.length,
      avgScore: scores.length ? scores.reduce((s, x) => s + (x.s ?? 0), 0) / scores.length : null,
      progress: all.length ? done.size / all.length : null,
    };
    if (a.lessonId) {
      const i = all.findIndex((x) => x.id === a.lessonId);
      if (i >= 0) {
        lesson = { id: all[i]!.id, title: all[i]!.title, moduleTitle: all[i]!.moduleTitle };
        if (i < all.length - 1) nextLesson = { id: all[i + 1]!.id, title: all[i + 1]!.title };
      }
    } else {
      const n = all.find((x) => !done.has(x.id));
      if (n) nextLesson = { id: n.id, title: n.title };
    }
  }
  const wrongTopics = [
    ...new Set(
      rows
        .filter((r) => r.correct === false)
        .map((r) => r.lessonId)
        .filter(Boolean),
    ),
  ] as string[];
  const suggestedLessons = wrongTopics.length
    ? (
        await db
          .select({ id: lessons.id, title: lessons.title })
          .from(lessons)
          .where(and(inArray(lessons.id, wrongTopics), eq(lessons.ownerId, userId)))
      ).map((l) => ({
        ...l,
        topic: rows.find((r) => r.lessonId === l.id && r.correct === false)?.topic ?? '',
      }))
    : [];
  const stored = a.rewardJson
    ? (JSON.parse(a.rewardJson) as { reward: RewardDto | null; note: string | null })
    : null;
  return {
    attempt: {
      id: a.id,
      kind: a.kind,
      title: a.title,
      startedAt: a.startedAt,
      submittedAt: a.submittedAt,
      durationSec: a.durationSec ?? 0,
      total: a.total,
      correct: a.correct ?? 0,
      wrong: a.wrong ?? 0,
      blank: a.blank ?? 0,
      scorePct: a.scorePct ?? 0,
      netScore: a.netScore ?? 0,
      penalty: a.penalty,
    },
    questions: rows.map(({ subjectId: _s, lessonId: _l, ...r }) => r),
    reward: stored?.reward ?? null,
    rewardNote: stored?.note ?? null,
    byTopic,
    byDifficulty,
    bySubject,
    lesson,
    subject,
    nextLesson,
    suggestedLessons,
  };
}

// ---------------- Visões ----------------
export async function getArena(db: Db, userId: string): Promise<ArenaDto> {
  const pos = await primaryPosition(db, userId);
  const subs = pos
    ? await db
        .select()
        .from(syllabusSubjects)
        .where(eq(syllabusSubjects.positionId, pos.id))
        .orderBy(asc(syllabusSubjects.sortOrder))
    : [];
  const sids = subs.map((s) => s.id);
  const ls = sids.length
    ? await db
        .select({
          id: lessons.id,
          title: lessons.title,
          subjectId: lessons.subjectId,
          status: lessons.status,
          quizStatus: lessons.quizStatus,
          moduleTitle: courseModules.title,
          mo: courseModules.sortOrder,
          so: lessons.sortOrder,
        })
        .from(lessons)
        .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
        .where(and(inArray(lessons.subjectId, sids), eq(lessons.status, 'ready')))
    : [];
  const all = await db
    .select()
    .from(attempts)
    .where(eq(attempts.userId, userId))
    .orderBy(desc(attempts.startedAt));
  const bank = sids.length
    ? await db
        .select({ s: questions.subjectId, n: sql<number>`count(*)` })
        .from(questions)
        .where(and(eq(questions.ownerId, userId), inArray(questions.subjectId, sids)))
        .groupBy(questions.subjectId)
    : [];
  const ans = await db
    .select({ s: questions.subjectId, correct: attemptAnswers.correct })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .innerJoin(questions, eq(questions.id, attemptAnswers.questionId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
      ),
    );
  const order = new Map(subs.map((s, i) => [s.id, i]));
  return {
    assessments: ls
      .sort((a, b) => order.get(a.subjectId)! - order.get(b.subjectId)! || a.mo - b.mo || a.so - b.so)
      .map((l) => {
        const la = all.filter((x) => x.lessonId === l.id && x.kind === 'licao');
        const best = la
          .filter((x) => x.submittedAt)
          .reduce<number | null>((m, x) => Math.max(m ?? 0, x.scorePct ?? 0), null);
        return {
          lessonId: l.id,
          title: l.title,
          subjectName: subs.find((s) => s.id === l.subjectId)!.name,
          moduleTitle: l.moduleTitle,
          quizStatus: l.quizStatus,
          lessonStatus: l.status,
          bestScore: best,
          openAttemptId: la.find((x) => !x.submittedAt)?.id ?? null,
        };
      }),
    subjects: subs.map((s) => {
      const sa = ans.filter((x) => x.s === s.id);
      return {
        id: s.id,
        name: s.name,
        bank: Number(bank.find((b) => b.s === s.id)?.n ?? 0),
        answered: sa.length,
        accuracy: sa.length ? sa.filter((x) => x.correct).length / sa.length : null,
      };
    }),
    recent: all
      .filter((x) => x.submittedAt)
      .slice(0, 12)
      .map(summary),
    open: all
      .filter((x) => !x.submittedAt)
      .slice(0, 5)
      .map(summary),
    totals: {
      answered: ans.length,
      correct: ans.filter((x) => x.correct).length,
      bank: bank.reduce((s, b) => s + Number(b.n), 0),
    },
  };
}

export async function getBestiary(db: Db, userId: string): Promise<BestiaryDto> {
  const hist = await answerHistory(db, userId);
  const monsters = [...hist].filter(([, h]) => !h[h.length - 1]!.correct);
  const defeated = [...hist].filter(([, h]) => h.some((x) => !x.correct) && h[h.length - 1]!.correct).length;
  if (!monsters.length) return { monsters: [], items: [], defeated };
  const qs = await db
    .select({
      id: questions.id,
      stem: questions.stem,
      subjectId: questions.subjectId,
      topic: questions.topic,
      difficulty: questions.difficulty,
      lessonId: questions.lessonId,
      subjectName: syllabusSubjects.name,
    })
    .from(questions)
    .innerJoin(syllabusSubjects, eq(syllabusSubjects.id, questions.subjectId))
    .where(
      and(
        eq(questions.ownerId, userId),
        inArray(
          questions.id,
          monsters.map(([id]) => id),
        ),
      ),
    );
  const items = qs
    .map((q) => {
      const h = hist.get(q.id)!;
      const wrongs = h.filter((x) => !x.correct);
      return {
        questionId: q.id,
        stem: q.stem,
        subjectId: q.subjectId,
        subjectName: q.subjectName,
        topic: q.topic,
        difficulty: q.difficulty,
        timesWrong: wrongs.length,
        lastWrongAt: wrongs[wrongs.length - 1]!.at,
        lessonId: q.lessonId,
      };
    })
    .sort((a, b) => b.timesWrong - a.timesWrong || b.lastWrongAt.localeCompare(a.lastWrongAt));
  const bySubject = new Map<string, BestiaryDto['monsters'][number]>();
  for (const i of items) {
    const m = bySubject.get(i.subjectId) ?? {
      subjectId: i.subjectId,
      subjectName: i.subjectName,
      count: 0,
      topics: [],
    };
    m.count++;
    const t = m.topics.find((x) => x.topic === (i.topic ?? 'Geral'));
    if (t) t.count++;
    else m.topics.push({ topic: i.topic ?? 'Geral', count: 1 });
    bySubject.set(i.subjectId, m);
  }
  return {
    monsters: [...bySubject.values()]
      .map((m) => ({ ...m, topics: m.topics.sort((a, b) => b.count - a.count) }))
      .sort((a, b) => b.count - a.count),
    items,
    defeated,
  };
}

/** Avaliação formal em andamento (aula ou simulado) — o Oráculo fica bloqueado enquanto durar. */
export async function hasOpenFormalAttempt(db: Db, userId: string): Promise<boolean> {
  const open = await db
    .select({ startedAt: attempts.startedAt, limit: attempts.timeLimitSec })
    .from(attempts)
    .where(
      and(
        eq(attempts.userId, userId),
        isNull(attempts.submittedAt),
        inArray(attempts.kind, ['licao', 'simulado']),
      ),
    );
  return open.some((o) => o.limit && Date.parse(o.startedAt) + o.limit * 1000 + GRACE_MS > Date.now());
}
