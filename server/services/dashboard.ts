import { and, desc, eq, sum } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { achievements, editais, userAchievements, users, xpEvents } from '../db/schema.js';
import { getSyllabus } from './editais.js';
import { getProfile } from './profile.js';
import { listContests } from './contests.js';
import type { DashboardDto } from '../../shared/api.js';
import { levelProgress, titleForLevel } from '../../shared/domain/progression.js';

/** Data civil de hoje no fuso do usuário (AAAA-MM-DD). */
export function todayInTimezone(tz: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA já usa AAAA-MM-DD
}

export function daysBetweenCivil(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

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
      // Moedas e cristais ainda não implementados (gamificação avançada, v0.9).
      coins: null,
      crystals: null,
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
    // Sem aulas/avaliações nesta versão: ausência de dados ≠ desempenho zero.
    performance: { accuracy: null, lessonsCompleted: null, syllabusCoverage: null, last7Days: null },
    achievements: earned,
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
      { id: 'plan', title: 'Gerar seu plano de estudos', done: false, available: false, href: null },
    ],
  };
}
