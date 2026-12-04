/** Meu Dia: agenda de hoje a partir da disponibilidade, do programa aprovado e do progresso real. */
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { attempts, flashcards } from '../db/schema.js';
import { agendaFor, distribute } from '../../shared/domain/plan.js';
import { getProfile } from './profile.js';
import { activePlanned } from './plans.js';
import { listContests } from './contests.js';
import { getAcademia } from './academia.js';
import { getBestiary } from './arena.js';
import { getMissions, studyDays } from './rewards.js';
import { daysBetweenCivil, streakFrom, todayInTimezone } from './time.js';
import type { TodayDto } from '../../shared/api.js';

export async function getToday(db: Db, userId: string): Promise<TodayDto> {
  const profile = await getProfile(db, userId);
  const tz = profile.timezone;
  const today = todayInTimezone(tz);
  const [y, m, d] = today.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay();
  const minutes = profile.availability?.minutesByWeekday ?? [0, 0, 0, 0, 0, 0, 0];
  const weekly = minutes.reduce((a, b) => a + b, 0);
  const academia = await getAcademia(db, userId);
  // Plano aprovado (versão ativa) tem prioridade; sem plano, a distribuição sugerida pelo edital.
  const approved = await activePlanned(db, userId, weekly);
  const planned =
    approved ??
    distribute(
      academia.subjects.map((s) => ({
        id: s.id,
        name: s.name,
        weight: s.weight,
        questions: s.editalQuestions,
        topics: s.topics,
      })),
      weekly,
    );
  const blocks = agendaFor(planned, minutes[weekday] ?? 0, Math.floor(date.getTime() / 86400_000));
  const lessonStatus = new Map(academia.plans.map((p) => [p.lessonId, p.status]));
  const due = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(and(eq(flashcards.userId, userId), sql`${flashcards.dueOn} <= ${today}`))
    )[0]?.n ?? 0,
  );
  const open = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.userId, userId), isNull(attempts.submittedAt)));
  const days = await studyDays(db, userId, tz, 60);
  const contestsList = await listContests(db, userId);
  const primary = contestsList.find((c) => c.isPrimary) ?? null;
  return {
    date: today,
    weekday,
    minutesToday: minutes[weekday] ?? 0,
    agenda: blocks.map((b) => {
      const s = academia.subjects.find((x) => x.id === b.subjectId)!;
      return {
        ...b,
        courseReady: s.status === 'ready',
        lesson: s.nextLesson
          ? {
              id: s.nextLesson.id,
              title: s.nextLesson.title,
              status: lessonStatus.get(s.nextLesson.id) ?? 'planned',
            }
          : null,
      };
    }),
    dueFlashcards: due,
    monsters: (await getBestiary(db, userId)).items.length,
    openAttempts: open.map((a) => ({
      id: a.id,
      kind: a.kind,
      title: a.title,
      startedAt: a.startedAt,
      submittedAt: null,
      total: a.total,
      correct: null,
      scorePct: null,
    })),
    missions: await getMissions(db, userId),
    streak: streakFrom(days, today),
    studiedToday: days.has(today),
    contest: primary
      ? {
          agency: primary.agency,
          positionName: primary.positionName,
          boardName: primary.boardName,
          examDate: primary.examDate,
          daysUntilExam: primary.examDate ? daysBetweenCivil(today, primary.examDate) : null,
        }
      : null,
  };
}
