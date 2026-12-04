import { and, desc, eq, gte, inArray, isNotNull, sql, sum } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  achievements,
  attemptAnswers,
  attempts,
  courseModules,
  courseSubjects,
  editais,
  flashcards,
  lessonProgress,
  lessons,
  progressEvents,
  userAchievements,
  users,
  xpEvents,
} from '../db/schema.js';
import { getWallet, studyDays } from './rewards.js';
import { getAcademia } from './academia.js';
import { getBestiary } from './arena.js';
import { streakFrom } from './time.js';
import { getSyllabus } from './editais.js';
import { getProfile } from './profile.js';
import { listContests } from './contests.js';
import type { DashboardDto } from '../../shared/api.js';
import { levelProgress, titleForLevel } from '../../shared/domain/progression.js';

export { todayInTimezone, daysBetweenCivil } from './time.js';
import { todayInTimezone, daysBetweenCivil } from './time.js';

export async function getDashboard(db: Db, userId: string, now = new Date()): Promise<DashboardDto> {
  const profile = await getProfile(db, userId);
  const xpRow = await db
    .select({ total: sum(xpEvents.xp) })
    .from(xpEvents)
    .where(eq(xpEvents.userId, userId));
  const xp = Number(xpRow[0]?.total ?? 0);
  const prog = levelProgress(xp);
  const contestsList = await listContests(db, userId);
  const primary = contestsList.find((c) => c.isPrimary) ?? null;
  const today = todayInTimezone(profile.timezone, now);

  const earned = await db
    .select({ code: achievements.code, title: achievements.title, earnedAt: userAchievements.earnedAt })
    .from(userAchievements)
    .innerJoin(achievements, eq(achievements.id, userAchievements.achievementId))
    .where(eq(userAchievements.userId, userId))
    .orderBy(desc(userAchievements.earnedAt))
    .limit(3);

  const minutes = profile.availability?.minutesByWeekday ?? null;
  const userRow = await db
    .select({ createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const joined = userRow[0] ? todayInTimezone(profile.timezone, new Date(userRow[0].createdAt)) : today;
  const allAchievements = await db
    .select({ id: userAchievements.achievementId })
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId));

  // Edital do concurso principal (Arquivo Real) e programa aprovado.
  const lastEdital = primary
    ? ((
        await db
          .select({ status: editais.status, isCurrent: editais.isCurrent })
          .from(editais)
          .where(and(eq(editais.ownerId, userId), eq(editais.positionId, primary.positionId)))
          .orderBy(desc(editais.createdAt))
          .limit(1)
      )[0] ?? null)
    : null;
  const syllabus = primary ? await getSyllabus(db, userId, primary.positionId) : null;
  const subjectsCount = syllabus?.subjects.length ?? 0;
  const topicsCount = syllabus?.subjects.reduce((a, s) => a + s.topics.length, 0) ?? 0;

  const wallet = await getWallet(db, userId);
  const courseReady =
    (
      await db
        .select({ id: courseSubjects.subjectId })
        .from(courseSubjects)
        .where(and(eq(courseSubjects.ownerId, userId), eq(courseSubjects.status, 'ready')))
        .limit(1)
    ).length > 0;

  return {
    hero: {
      displayName: profile.displayName,
      avatar: profile.avatar,
      avatarDisplay: profile.photoUpdatedAt ? profile.avatarDisplay : 'avatar',
      photoUpdatedAt: profile.photoUpdatedAt,
      xp: prog.xp,
      level: prog.level,
      title: titleForLevel(prog.level),
      currentLevelXp: prog.currentLevelXp,
      nextLevelXp: prog.nextLevelXp,
      coins: wallet.coins,
      crystals: wallet.crystals,
      stats: {
        daysOnJourney: daysBetweenCivil(joined, today) + 1,
        contests: contestsList.filter((c) => c.status === 'active').length,
        weeklyMinutes: minutes ? minutes.reduce((a, b) => a + b, 0) : null,
        achievements: allAchievements.length,
      },
    },
    primaryContest: primary
      ? {
          ...primary,
          daysUntilExam: primary.examDate ? daysBetweenCivil(today, primary.examDate) : null,
          edital: {
            status: lastEdital?.status ?? null,
            isCurrent: syllabus?.isCurrent ?? lastEdital?.isCurrent ?? null,
            subjects: subjectsCount,
            topics: topicsCount,
          },
        }
      : null,
    availability: minutes
      ? { minutesByWeekday: minutes, weeklyMinutes: minutes.reduce((a, b) => a + b, 0) }
      : null,
    performance: await performance(db, userId, profile.timezone, today, syllabus, now),
    campaign: await campaign(db, userId, profile.timezone, now),
    achievements: earned,
    activity: await recentActivity(db, userId),
    setupMissions: [
      {
        id: 'onboarding',
        title: 'Concluir o diagnóstico inicial do herói',
        done: profile.onboardingCompletedAt !== null,
        available: true,
        href: '/onboarding',
      },
      {
        id: 'contest',
        title: 'Cadastrar seu concurso principal',
        done: contestsList.length > 0,
        available: true,
        href: '/app/concursos/novo',
      },
      {
        id: 'edital',
        title: 'Importar o edital no Arquivo Real',
        done: subjectsCount > 0,
        available: contestsList.length > 0,
        href: '/app/editais',
      },
      {
        id: 'plan',
        title: 'Estruturar o primeiro curso na Academia',
        done: courseReady,
        available: subjectsCount > 0,
        href: '/app/academia',
      },
    ],
  };
}

/** Indicadores reais da Central. Tempo de estudo é estimado a partir de etapas de aula e avaliações registradas. */
async function performance(
  db: Db,
  userId: string,
  tz: string,
  today: string,
  syllabus: Awaited<ReturnType<typeof getSyllabus>>,
  now: Date,
): Promise<DashboardDto['performance']> {
  const ans = await db
    .select({ correct: attemptAnswers.correct })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
      ),
    );
  const subjectIds = syllabus?.subjects.map((s) => s.id) ?? [];
  const ls = subjectIds.length
    ? await db
        .select({ id: lessons.id, topicsJson: lessons.topicsJson, durationMin: lessons.durationMin })
        .from(lessons)
        .where(inArray(lessons.subjectId, subjectIds))
    : [];
  const done = ls.length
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
    : [];
  const allTopics = new Set(syllabus?.subjects.flatMap((s) => s.topics.map((t) => t.label)) ?? []);
  const covered = new Set<string>();
  for (const l of ls)
    if (done.includes(l.id))
      for (const t of JSON.parse(l.topicsJson) as string[]) if (allTopics.has(t)) covered.add(t);

  // Tempo estimado dos últimos 7 dias.
  const since = new Date(now.getTime() - 8 * 86400_000).toISOString();
  const ev = await db
    .select({
      kind: progressEvents.kind,
      at: progressEvents.occurredAt,
      resourceId: progressEvents.resourceId,
    })
    .from(progressEvents)
    .where(and(eq(progressEvents.userId, userId), gte(progressEvents.occurredAt, since)));
  const subm = await db
    .select({ at: attempts.submittedAt, d: attempts.durationSec })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), gte(attempts.submittedAt, since)));
  const dur = new Map(ls.map((l) => [l.id, l.durationMin]));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getTime() - (6 - i) * 86400_000);
    return todayInTimezone(tz, d);
  });
  const minutes = new Map(days.map((d) => [d, 0]));
  for (const e of ev) {
    const d = todayInTimezone(tz, new Date(e.at));
    if (!minutes.has(d)) continue;
    if (e.kind === 'lesson_step') minutes.set(d, minutes.get(d)! + (dur.get(e.resourceId ?? '') ?? 49) / 7);
    if (e.kind === 'flashcard_review') minutes.set(d, minutes.get(d)! + 0.5);
  }
  for (const a of subm) {
    if (!a.at) continue;
    const d = todayInTimezone(tz, new Date(a.at));
    if (minutes.has(d)) minutes.set(d, minutes.get(d)! + (a.d ?? 0) / 60);
  }
  const any = [...minutes.values()].some((m) => m > 0);
  void today;
  return {
    accuracy: ans.length ? { correct: ans.filter((a) => a.correct).length, answered: ans.length } : null,
    lessonsCompleted: ls.length ? { done: done.length, total: ls.length } : null,
    syllabusCoverage: allTopics.size && ls.length ? covered.size / allTopics.size : null,
    last7Days: any ? days.map((d) => ({ date: d, minutes: Math.round(minutes.get(d)!) })) : null,
  };
}

/** Atividades recentes reais: aulas concluídas, avaliações entregues, editais aprovados e conquistas. */
async function recentActivity(db: Db, userId: string): Promise<DashboardDto['activity']> {
  const ev = await db
    .select({ kind: progressEvents.kind, at: progressEvents.occurredAt, rid: progressEvents.resourceId })
    .from(progressEvents)
    .where(
      and(
        eq(progressEvents.userId, userId),
        inArray(progressEvents.kind, [
          'lesson_completed',
          'attempt_submitted',
          'chest_claimed',
          'mission_special_claimed',
        ]),
      ),
    )
    .orderBy(desc(progressEvents.occurredAt))
    .limit(8);
  const out: DashboardDto['activity'] = [];
  for (const e of ev) {
    if (e.kind === 'lesson_completed' && e.rid) {
      const l = (
        await db.select({ t: lessons.title }).from(lessons).where(eq(lessons.id, e.rid)).limit(1)
      )[0];
      out.push({ kind: 'aula', text: `Aula concluída: ${l?.t ?? 'aula'}`, at: e.at });
    } else if (e.kind === 'attempt_submitted' && e.rid) {
      const a = (
        await db
          .select({ total: attempts.total, correct: attempts.correct, blank: attempts.blank })
          .from(attempts)
          .where(eq(attempts.id, e.rid))
          .limit(1)
      )[0];
      if (a)
        out.push({
          kind: 'questoes',
          text: `${a.total - (a.blank ?? 0)} questões resolvidas (${a.correct ?? 0} acertos)`,
          at: e.at,
        });
    } else if (e.kind === 'chest_claimed')
      out.push({ kind: 'missao', text: 'Baú da semana aberto', at: e.at });
    else out.push({ kind: 'missao', text: 'Missão especial concluída', at: e.at });
  }
  const ed = await db
    .select({ name: editais.fileName, at: editais.approvedAt })
    .from(editais)
    .where(and(eq(editais.ownerId, userId), isNotNull(editais.approvedAt)))
    .orderBy(desc(editais.approvedAt))
    .limit(3);
  for (const x of ed) out.push({ kind: 'edital', text: `Edital aprovado: ${x.name}`, at: x.at! });
  const ach = await db
    .select({ title: achievements.title, at: userAchievements.earnedAt })
    .from(userAchievements)
    .innerJoin(achievements, eq(achievements.id, userAchievements.achievementId))
    .where(eq(userAchievements.userId, userId))
    .orderBy(desc(userAchievements.earnedAt))
    .limit(3);
  for (const x of ach) out.push({ kind: 'conquista', text: `Conquista: ${x.title}`, at: x.at });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
}

/** Campanha: onde o candidato parou, módulos por disciplina, XP por dia e pendências. */
async function campaign(db: Db, userId: string, tz: string, now: Date): Promise<DashboardDto['campaign']> {
  const ac = await getAcademia(db, userId);
  const ids = ac.subjects.map((s) => s.id);
  const mods = ids.length
    ? await db
        .select({
          id: courseModules.id,
          subjectId: courseModules.subjectId,
          title: courseModules.title,
          o: courseModules.sortOrder,
        })
        .from(courseModules)
        .where(inArray(courseModules.subjectId, ids))
    : [];
  const ls = ids.length
    ? await db
        .select({
          id: lessons.id,
          moduleId: lessons.moduleId,
          subjectId: lessons.subjectId,
          title: lessons.title,
          o: lessons.sortOrder,
          status: lessons.status,
        })
        .from(lessons)
        .where(inArray(lessons.subjectId, ids))
    : [];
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
  const done = new Set(prog.filter((p) => p.completedAt).map((p) => p.lessonId));
  const modOrder = new Map(mods.map((m) => [m.id, m.o]));
  const ordered = [...ls].sort(
    (a, b) =>
      ids.indexOf(a.subjectId) - ids.indexOf(b.subjectId) ||
      (modOrder.get(a.moduleId) ?? 0) - (modOrder.get(b.moduleId) ?? 0) ||
      a.o - b.o,
  );
  // Continuar: última aula iniciada e não concluída; senão, a próxima da disciplina mais avançada; senão, a primeira.
  const inProgress = prog
    .filter((p) => !p.completedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const lastDone = prog
    .filter((p) => p.completedAt)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  let target = inProgress ? ordered.find((l) => l.id === inProgress.lessonId) : undefined;
  if (!target && lastDone) {
    const s = ordered.find((l) => l.id === lastDone.lessonId)?.subjectId;
    target = ordered.find((l) => l.subjectId === s && !done.has(l.id));
  }
  target ??= ordered.find((l) => !done.has(l.id));
  const tp = target ? prog.find((p) => p.lessonId === target!.id) : undefined;
  const tm = target ? mods.find((m) => m.id === target!.moduleId) : undefined;
  const subjMods = (sid: string) => mods.filter((m) => m.subjectId === sid).sort((a, b) => a.o - b.o);

  const since = new Date(now.getTime() - 8 * 86400_000).toISOString();
  const xpRows = await db
    .select({ xp: xpEvents.xp, at: xpEvents.createdAt })
    .from(xpEvents)
    .where(and(eq(xpEvents.userId, userId), gte(xpEvents.createdAt, since)));
  const days = Array.from({ length: 7 }, (_, i) =>
    todayInTimezone(tz, new Date(now.getTime() - (6 - i) * 86400_000)),
  );
  const xpByDay = days.map((d) => ({
    date: d,
    xp: xpRows.filter((r) => todayInTimezone(tz, new Date(r.at)) === d).reduce((a, r) => a + r.xp, 0),
  }));
  const today = todayInTimezone(tz, now);
  const due = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(and(eq(flashcards.userId, userId), sql`${flashcards.dueOn} <= ${today}`))
    )[0]?.n ?? 0,
  );
  return {
    continue:
      target && tm
        ? {
            lessonId: target.id,
            title: target.title,
            subjectId: target.subjectId,
            subjectName: ac.subjects.find((s) => s.id === target!.subjectId)!.name,
            moduleTitle: tm.title,
            moduleIndex: subjMods(target.subjectId).findIndex((m) => m.id === tm.id),
            lessonIndex: target.o,
            stepsDone: tp ? (JSON.parse(tp.stepsJson) as string[]).length : 0,
            totalSteps: 8,
            status: target.status,
            started: !!tp,
          }
        : null,
    subjects: ac.subjects.map((s) => ({
      id: s.id,
      name: s.name,
      structured: s.status === 'ready',
      progress: s.progress,
      lessonsDone: s.lessonsDone,
      lessons: s.lessons,
      accuracy: s.accuracy,
      modules: subjMods(s.id).map((m) => {
        const ml = ls.filter((l) => l.moduleId === m.id);
        return { title: m.title, done: ml.filter((l) => done.has(l.id)).length, total: ml.length };
      }),
    })),
    xpByDay,
    streak: streakFrom(await studyDays(db, userId, tz, 60), today),
    flashcardsDue: due,
    monsters: (await getBestiary(db, userId)).items.length,
  };
}
