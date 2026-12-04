/**
 * Recompensas e gamificação (17_GAMIFICACAO.md). Toda recompensa nasce de um progress_event
 * com chave de idempotência: repetir a mesma ação nunca concede XP, moedas ou cristais duas vezes.
 * Notas, acertos e indicadores nunca são alterados pela gamificação.
 */
import { and, desc, eq, gte, inArray, isNotNull, sql, sum } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  achievements,
  attemptAnswers,
  attempts,
  contests,
  flashcards,
  lessonProgress,
  lessons,
  oracleConversations,
  oracleMessages,
  positions,
  progressEvents,
  syllabusSubjects,
  userAchievements,
  walletEvents,
  xpEvents,
} from '../db/schema.js';
import { ACHIEVEMENT_CATALOG, seedCatalog, type AchievementMetric } from '../db/seed-catalog.js';
import { HttpError } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { getProfile } from './profile.js';
import { streakFrom, todayInTimezone } from './time.js';
import type { AchievementDto, MissionDto, MissionsDto, RewardDto } from '../../shared/api.js';

export const REWARD_RULE_VERSION = 'rewards-v1';

export interface Grant {
  kind: string;
  resourceType: string;
  resourceId?: string | null;
  dedupeKey: string;
  xp?: number;
  coins?: number;
  crystals?: number;
}

/** Registra o evento e a recompensa. Retorna o que foi concedido (zeros se já existia). */
export async function grant(db: Db, userId: string, g: Grant): Promise<RewardDto & { granted: boolean }> {
  const id = newId();
  const inserted = await db
    .insert(progressEvents)
    .values({
      id,
      userId,
      resourceType: g.resourceType,
      resourceId: g.resourceId ?? null,
      kind: g.kind,
      occurredAt: nowIso(),
      dedupeKey: g.dedupeKey,
    })
    .onConflictDoNothing()
    .returning({ id: progressEvents.id });
  if (!inserted.length) return { granted: false, xp: 0, coins: 0, crystals: 0, achievements: [] };
  const xp = Math.max(0, Math.round(g.xp ?? 0));
  const coins = Math.max(0, Math.round(g.coins ?? 0));
  const crystals = Math.max(0, Math.round(g.crystals ?? 0));
  if (xp > 0)
    await db
      .insert(xpEvents)
      .values({ id: newId(), userId, sourceEventId: id, xp, ruleVersion: REWARD_RULE_VERSION })
      .onConflictDoNothing();
  if (coins > 0 || crystals > 0)
    await db
      .insert(walletEvents)
      .values({ id: newId(), userId, sourceEventId: id, coins, crystals })
      .onConflictDoNothing();
  return { granted: true, xp, coins, crystals, achievements: [] };
}

export async function getWallet(db: Db, userId: string): Promise<{ coins: number; crystals: number }> {
  const r = await db
    .select({ coins: sum(walletEvents.coins), crystals: sum(walletEvents.crystals) })
    .from(walletEvents)
    .where(eq(walletEvents.userId, userId));
  return { coins: Number(r[0]?.coins ?? 0), crystals: Number(r[0]?.crystals ?? 0) };
}

export async function getTotalXp(db: Db, userId: string): Promise<number> {
  const r = await db
    .select({ t: sum(xpEvents.xp) })
    .from(xpEvents)
    .where(eq(xpEvents.userId, userId));
  return Number(r[0]?.t ?? 0);
}

/** Tipos de evento que contam como "dia de estudo" para a sequência. */
export const STUDY_KINDS = ['lesson_step', 'lesson_completed', 'attempt_submitted', 'flashcard_review'];

export async function studyDays(db: Db, userId: string, tz: string, sinceDays = 400): Promise<Set<string>> {
  const since = new Date(Date.now() - sinceDays * 86400_000).toISOString();
  const rows = await db
    .select({ at: progressEvents.occurredAt })
    .from(progressEvents)
    .where(
      and(
        eq(progressEvents.userId, userId),
        inArray(progressEvents.kind, STUDY_KINDS),
        gte(progressEvents.occurredAt, since),
      ),
    );
  return new Set(rows.map((r) => todayInTimezone(tz, new Date(r.at))));
}

// ---------------- Métricas e conquistas ----------------
export type Metrics = Record<AchievementMetric, number>;

export async function computeMetrics(db: Db, userId: string, tz: string): Promise<Metrics> {
  const today = todayInTimezone(tz);
  const done = await db
    .select({ lessonId: lessonProgress.lessonId })
    .from(lessonProgress)
    .where(and(eq(lessonProgress.userId, userId), isNotNull(lessonProgress.completedAt)));
  const subm = await db
    .select({
      id: attempts.id,
      kind: attempts.kind,
      lessonId: attempts.lessonId,
      total: attempts.total,
      correct: attempts.correct,
      scorePct: attempts.scorePct,
    })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), isNotNull(attempts.submittedAt)));
  const answered = await db
    .select({ n: sql<number>`count(*)` })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
      ),
    );
  const reviews = await db
    .select({ n: sql<number>`count(*)` })
    .from(progressEvents)
    .where(and(eq(progressEvents.userId, userId), eq(progressEvents.kind, 'flashcard_review')));
  const syl = await db
    .select({ n: sql<number>`count(*)` })
    .from(syllabusSubjects)
    .innerJoin(positions, eq(positions.id, syllabusSubjects.positionId))
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(eq(contests.ownerId, userId));

  // Módulos concluídos: todas as aulas concluídas e com avaliação entregue.
  const doneSet = new Set(done.map((d) => d.lessonId));
  const assessed = new Set(subm.filter((a) => a.kind === 'licao' && a.lessonId).map((a) => a.lessonId!));
  const mods = await db
    .select({ moduleId: lessons.moduleId, id: lessons.id })
    .from(lessons)
    .where(eq(lessons.ownerId, userId));
  const byModule = new Map<string, string[]>();
  for (const l of mods) byModule.set(l.moduleId, [...(byModule.get(l.moduleId) ?? []), l.id]);
  let modules = 0;
  for (const ids of byModule.values()) if (ids.every((i) => doneSet.has(i) && assessed.has(i))) modules++;

  return {
    syllabus: Number(syl[0]?.n ?? 0) > 0 ? 1 : 0,
    lessons: done.length,
    assessments: subm.filter((a) => a.kind === 'licao').length,
    lessonHigh: subm.filter((a) => a.kind === 'licao' && (a.scorePct ?? 0) >= 0.8).length,
    perfect: subm.filter((a) => a.total >= 5 && a.correct === a.total).length,
    modules,
    answered: Number(answered[0]?.n ?? 0),
    simulados: subm.filter((a) => a.kind === 'simulado').length,
    defeated: (await bestiaryDefeated(db, userId)).length,
    reviews: Number(reviews[0]?.n ?? 0),
    streak: streakFrom(await studyDays(db, userId, tz), today),
  };
}

/** Questões que já foram erradas e cuja resposta mais recente está correta. */
export async function bestiaryDefeated(db: Db, userId: string): Promise<string[]> {
  const rows = await answerHistory(db, userId);
  const out: string[] = [];
  for (const [qid, hist] of rows)
    if (hist.some((h) => !h.correct) && hist[hist.length - 1]!.correct) out.push(qid);
  return out;
}

/** Histórico (em ordem cronológica) de respostas corrigidas por questão. */
export async function answerHistory(
  db: Db,
  userId: string,
): Promise<Map<string, Array<{ correct: boolean; at: string }>>> {
  const rows = await db
    .select({
      questionId: attemptAnswers.questionId,
      correct: attemptAnswers.correct,
      at: attempts.submittedAt,
    })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
      ),
    )
    .orderBy(attempts.submittedAt);
  const map = new Map<string, Array<{ correct: boolean; at: string }>>();
  for (const r of rows)
    map.set(r.questionId, [...(map.get(r.questionId) ?? []), { correct: !!r.correct, at: r.at ?? '' }]);
  return map;
}

let catalogReady = false;
/** Concede conquistas cujos critérios foram atingidos. Retorna os títulos recém-conquistados. */
export async function evaluateAchievements(db: Db, userId: string): Promise<string[]> {
  if (!catalogReady) {
    await seedCatalog(db);
    catalogReady = true;
  }
  const profile = await getProfile(db, userId);
  const m = await computeMetrics(db, userId, profile.timezone);
  const have = new Set(
    (
      await db
        .select({ id: userAchievements.achievementId })
        .from(userAchievements)
        .where(eq(userAchievements.userId, userId))
    ).map((r) => r.id),
  );
  const fresh: string[] = [];
  for (const a of ACHIEVEMENT_CATALOG) {
    const id = `ach_${a.code}`;
    if (have.has(id) || m[a.metric] < a.goal) continue;
    const r = await db
      .insert(userAchievements)
      .values({ userId, achievementId: id, earnedAt: nowIso() })
      .onConflictDoNothing()
      .returning({ id: userAchievements.achievementId });
    if (r.length) fresh.push(a.title);
  }
  return fresh;
}

export async function listAchievements(db: Db, userId: string): Promise<AchievementDto[]> {
  await evaluateAchievements(db, userId);
  const profile = await getProfile(db, userId);
  const m = await computeMetrics(db, userId, profile.timezone);
  const earned = await db
    .select({ id: userAchievements.achievementId, at: userAchievements.earnedAt })
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId));
  const at = new Map(earned.map((e) => [e.id, e.at]));
  const rows = await db.select().from(achievements);
  const known = new Set(rows.map((r) => r.code));
  return ACHIEVEMENT_CATALOG.filter((a) => known.has(a.code)).map((a) => ({
    code: a.code,
    title: a.title,
    description: a.description,
    icon: a.icon,
    earnedAt: at.get(`ach_${a.code}`) ?? null,
    progress: { current: Math.min(m[a.metric], a.goal), goal: a.goal },
  }));
}

// ---------------- Missões diárias ----------------
const MISSION_REWARD = { xp: 50, coins: 10 };

interface MissionDef {
  code: string;
  title: string;
  description: string;
  icon: MissionDto['icon'];
  href: string;
}
const MISSIONS: MissionDef[] = [
  {
    code: 'aula_do_dia',
    title: 'Avançar 3 etapas de aula',
    description: 'Estude na Academia: cada etapa concluída da aula conta.',
    icon: 'books',
    href: '/app/academia',
  },
  {
    code: 'questoes_10',
    title: 'Resolver 10 questões',
    description: 'Questões entregues na Arena, avaliações ou simulados.',
    icon: 'swords',
    href: '/app/questoes',
  },
  {
    code: 'revisao_do_dia',
    title: 'Revisar 10 flashcards',
    description: 'Revisão espaçada dos cartões das suas aulas (ou todos os devidos, se houver menos).',
    icon: 'cycle',
    href: '/app/revisoes',
  },
  {
    code: 'bestiario',
    title: 'Enfrentar o Bestiário',
    description: 'Refazer questões que você errou e derrotar ao menos um monstro.',
    icon: 'slime',
    href: '/app/erros',
  },
  {
    code: 'oraculo',
    title: 'Consultar o Oráculo',
    description: 'Tirar ao menos uma dúvida com o Professor IA.',
    icon: 'wizard',
    href: '/app/oraculo',
  },
];

async function todayEvents(db: Db, userId: string, tz: string, today: string) {
  const since = new Date(Date.now() - 50 * 3600_000).toISOString();
  const ev = await db
    .select({ kind: progressEvents.kind, at: progressEvents.occurredAt, key: progressEvents.dedupeKey })
    .from(progressEvents)
    .where(and(eq(progressEvents.userId, userId), gte(progressEvents.occurredAt, since)));
  return ev.filter((e) => todayInTimezone(tz, new Date(e.at)) === today);
}

export async function getMissions(db: Db, userId: string): Promise<MissionsDto> {
  const profile = await getProfile(db, userId);
  const tz = profile.timezone;
  const today = todayInTimezone(tz);
  const ev = await todayEvents(db, userId, tz, today);
  const since = new Date(Date.now() - 50 * 3600_000).toISOString();

  const subm = (
    await db
      .select({
        id: attempts.id,
        kind: attempts.kind,
        at: attempts.submittedAt,
        total: attempts.total,
        blank: attempts.blank,
        correct: attempts.correct,
      })
      .from(attempts)
      .where(and(eq(attempts.userId, userId), gte(attempts.submittedAt, since)))
  ).filter((a) => a.at && todayInTimezone(tz, new Date(a.at)) === today);
  const answeredToday = subm.reduce((s, a) => s + (a.total - (a.blank ?? 0)), 0);
  const totalCards = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(eq(flashcards.userId, userId))
    )[0]?.n ?? 0,
  );
  const dueStart = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(and(eq(flashcards.userId, userId), sql`${flashcards.dueOn} <= ${today}`))
    )[0]?.n ?? 0,
  );
  const reviewsToday = ev.filter((e) => e.kind === 'flashcard_review').length;
  const reviewGoal = Math.max(1, Math.min(10, reviewsToday + dueStart));
  const convs = await db
    .select({ id: oracleConversations.id })
    .from(oracleConversations)
    .where(eq(oracleConversations.userId, userId));
  const oracleToday = convs.length
    ? (
        await db
          .select({ at: oracleMessages.createdAt })
          .from(oracleMessages)
          .where(
            and(
              inArray(
                oracleMessages.conversationId,
                convs.map((c) => c.id),
              ),
              eq(oracleMessages.role, 'user'),
              gte(oracleMessages.createdAt, since),
            ),
          )
      ).filter((m) => todayInTimezone(tz, new Date(m.at)) === today).length
    : 0;
  const monsters = (await answerHistory(db, userId)).size;
  const bestiaryWins = subm.filter((a) => a.kind === 'revisao' && (a.correct ?? 0) > 0).length;
  const claimed = new Set(ev.filter((e) => e.kind === 'mission_claimed').map((e) => e.key.split(':')[2]));

  const state: Record<string, { progress: number; goal: number; available: boolean }> = {
    aula_do_dia: { progress: ev.filter((e) => e.kind === 'lesson_step').length, goal: 3, available: true },
    questoes_10: { progress: answeredToday, goal: 10, available: true },
    revisao_do_dia: { progress: reviewsToday, goal: reviewGoal, available: totalCards > 0 },
    bestiario: { progress: bestiaryWins, goal: 1, available: monsters > 0 },
    oraculo: { progress: oracleToday, goal: 1, available: true },
  };
  const daily = MISSIONS.map((m) => {
    const s = state[m.code]!;
    return {
      ...m,
      progress: Math.min(s.progress, s.goal),
      goal: s.goal,
      done: s.available && s.progress >= s.goal,
      claimed: claimed.has(m.code),
      available: s.available,
      reward: MISSION_REWARD,
    };
  });
  return { date: today, daily, claimedCount: daily.filter((d) => d.claimed).length };
}

export async function claimMission(db: Db, userId: string, code: string): Promise<RewardDto> {
  const m = await getMissions(db, userId);
  const mission = m.daily.find((d) => d.code === code);
  if (!mission) throw new HttpError(404, 'not_found', 'Missão não encontrada.');
  if (!mission.done)
    throw new HttpError(409, 'mission_incomplete', 'Conclua a missão antes de resgatar a recompensa.');
  const r = await grant(db, userId, {
    kind: 'mission_claimed',
    resourceType: 'mission',
    resourceId: code,
    dedupeKey: `mission:${m.date}:${code}`,
    ...MISSION_REWARD,
  });
  if (!r.granted) throw new HttpError(409, 'already_claimed', 'Recompensa desta missão já resgatada hoje.');
  return { ...r, achievements: await evaluateAchievements(db, userId) };
}

/** Atividade recente (para o Observatório e a Central). */
export async function recentSubmitted(db: Db, userId: string, sinceIso: string) {
  return db
    .select({
      id: attempts.id,
      kind: attempts.kind,
      submittedAt: attempts.submittedAt,
      total: attempts.total,
      correct: attempts.correct,
      blank: attempts.blank,
      subjectId: attempts.subjectId,
    })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), gte(attempts.submittedAt, sinceIso)))
    .orderBy(desc(attempts.submittedAt));
}
