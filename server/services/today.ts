/** Meu Dia: agenda de hoje a partir da disponibilidade, do programa aprovado e do progresso real. */
import { and, eq, gte, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { attempts, flashcards, lessons, progressEvents } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { agendaFor, distribute } from '../../shared/domain/plan.js';
import { getProfile } from './profile.js';
import { activePlanned } from './plans.js';
import { listContests } from './contests.js';
import { getAcademia } from './academia.js';
import { getBestiary } from './arena.js';
import { getMissions, studyDays } from './rewards.js';
import { addDaysCivil, daysBetweenCivil, streakFrom, todayInTimezone } from './time.js';
import type { TodayDto } from '../../shared/api.js';

/** Realizado num dia civil: etapas e aulas concluídas, questões respondidas, revisões e minutos estimados. */
async function doneOn(db: Db, userId: string, tz: string, day: string) {
  const since = new Date(Date.parse(`${day}T00:00:00Z`) - 36 * 3600_000).toISOString();
  const until = new Date(Date.parse(`${day}T00:00:00Z`) + 60 * 3600_000).toISOString();
  const ev = (
    await db
      .select({ kind: progressEvents.kind, at: progressEvents.occurredAt, rid: progressEvents.resourceId })
      .from(progressEvents)
      .where(and(eq(progressEvents.userId, userId), gte(progressEvents.occurredAt, since)))
  ).filter((e) => e.at < until && todayInTimezone(tz, new Date(e.at)) === day);
  const subm = (
    await db
      .select({
        at: attempts.submittedAt,
        total: attempts.total,
        blank: attempts.blank,
        d: attempts.durationSec,
      })
      .from(attempts)
      .where(and(eq(attempts.userId, userId), gte(attempts.submittedAt, since)))
  ).filter((a) => a.at && a.at < until && todayInTimezone(tz, new Date(a.at)) === day);
  const lessonIds = [...new Set(ev.filter((e) => e.kind === 'lesson_step').map((e) => e.rid ?? ''))].filter(
    Boolean,
  );
  const dur = new Map<string, number>();
  for (const id of lessonIds) {
    const r = await db.select({ m: lessons.durationMin }).from(lessons).where(eq(lessons.id, id)).limit(1);
    if (r[0]) dur.set(id, r[0].m);
  }
  let minutes = 0;
  for (const e of ev) {
    if (e.kind === 'lesson_step') minutes += (dur.get(e.rid ?? '') ?? 49) / 7;
    if (e.kind === 'flashcard_review') minutes += 0.5;
  }
  for (const a of subm) minutes += (a.d ?? 0) / 60;
  return {
    lessonSteps: ev.filter((e) => e.kind === 'lesson_step').length,
    lessonsCompleted: ev.filter((e) => e.kind === 'lesson_completed').length,
    questions: subm.reduce((s, a) => s + (a.total - (a.blank ?? 0)), 0),
    reviews: ev.filter((e) => e.kind === 'flashcard_review').length,
    minutes: Math.round(minutes),
  };
}

export async function getToday(db: Db, userId: string, dateParam?: string): Promise<TodayDto> {
  const profile = await getProfile(db, userId);
  const tz = profile.timezone;
  const realToday = todayInTimezone(tz);
  let today = realToday;
  if (dateParam) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateParam) || Math.abs(daysBetweenCivil(realToday, dateParam)) > 60)
      throw new HttpError(422, 'invalid_date', 'Escolha uma data até 60 dias antes ou depois de hoje.');
    today = dateParam;
  }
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
  // Próximo dia com estudo planejado (até 7 dias adiante).
  let next: TodayDto['next'] = null;
  for (let i = 1; i <= 7 && !next; i++) {
    const nd = addDaysCivil(today, i);
    const wd = new Date(`${nd}T12:00:00Z`).getUTCDay();
    if ((minutes[wd] ?? 0) <= 0) continue;
    const nb = agendaFor(planned, minutes[wd] ?? 0, Math.floor(Date.parse(`${nd}T00:00:00Z`) / 86400_000));
    if (nb.length)
      next = {
        date: nd,
        agenda: nb.map((b) => ({
          subjectName: academia.subjects.find((x) => x.id === b.subjectId)?.name ?? b.subjectName,
          minutes: b.minutes,
          kind: b.kind,
        })),
      };
  }
  return {
    date: today,
    today: realToday,
    isToday: today === realToday,
    studyStart: profile.preferences.studyStart ?? '08:00',
    done: today <= realToday ? await doneOn(db, userId, tz, today) : null,
    next,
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
    streak: streakFrom(days, realToday),
    studiedToday: days.has(realToday),
    contest: primary
      ? {
          agency: primary.agency,
          positionName: primary.positionName,
          boardName: primary.boardName,
          examDate: primary.examDate,
          daysUntilExam: primary.examDate ? daysBetweenCivil(realToday, primary.examDate) : null,
        }
      : null,
  };
}
