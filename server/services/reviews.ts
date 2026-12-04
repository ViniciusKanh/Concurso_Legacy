/**
 * Revisões com flashcards (revisão espaçada, SM-2 simplificado). Datas civis no fuso do candidato.
 * Descanso não é penalizado: cartões atrasados apenas continuam devidos, sem perda de XP.
 */
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { flashcards, lessons, progressEvents, syllabusSubjects } from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { nowIso } from '../security/crypto.js';
import { getProfile } from './profile.js';
import { addDaysCivil, todayInTimezone } from './time.js';
import { evaluateAchievements, grant } from './rewards.js';
import type { FlashcardDto, ReviewDeckDto, RewardDto } from '../../shared/api.js';

export type Grade = 'again' | 'hard' | 'good' | 'easy';

/** Próximo intervalo (dias) e facilidade. Função pura (testada). */
export function schedule(card: { intervalDays: number; ease: number; reps: number }, grade: Grade) {
  let { intervalDays, ease, reps } = card;
  let lapse = 0;
  if (grade === 'again') {
    reps = 0;
    intervalDays = 0;
    ease = Math.max(1.3, ease - 0.2);
    lapse = 1;
  } else {
    reps += 1;
    if (grade === 'hard') {
      intervalDays = Math.max(1, Math.round(intervalDays * 1.2));
      ease = Math.max(1.3, ease - 0.15);
    } else {
      const base = reps === 1 ? 1 : reps === 2 ? 3 : Math.round(intervalDays * ease);
      intervalDays = grade === 'easy' ? Math.max(base + 1, Math.round(base * 1.3)) : Math.max(1, base);
      if (grade === 'easy') ease = Math.min(3.2, ease + 0.15);
    }
  }
  return { intervalDays: Math.min(intervalDays, 365), ease: Math.round(ease * 100) / 100, reps, lapse };
}

export async function getDeck(db: Db, userId: string): Promise<ReviewDeckDto> {
  const profile = await getProfile(db, userId);
  const today = todayInTimezone(profile.timezone);
  const rows = await db
    .select({
      c: flashcards,
      lessonTitle: lessons.title,
      subjectName: syllabusSubjects.name,
    })
    .from(flashcards)
    .innerJoin(lessons, eq(lessons.id, flashcards.lessonId))
    .innerJoin(syllabusSubjects, eq(syllabusSubjects.id, flashcards.subjectId))
    .where(eq(flashcards.userId, userId))
    .orderBy(asc(flashcards.dueOn), asc(flashcards.createdAt));
  const due = rows.filter((r) => r.c.dueOn <= today);
  const since = new Date(Date.now() - 50 * 3600_000).toISOString();
  const reviewed = await db
    .select({ at: progressEvents.occurredAt })
    .from(progressEvents)
    .where(
      and(
        eq(progressEvents.userId, userId),
        eq(progressEvents.kind, 'flashcard_review'),
        gt(progressEvents.occurredAt, since),
      ),
    );
  const bySubject = new Map<string, { due: number; total: number }>();
  for (const r of rows) {
    const v = bySubject.get(r.subjectName) ?? { due: 0, total: 0 };
    v.total++;
    if (r.c.dueOn <= today) v.due++;
    bySubject.set(r.subjectName, v);
  }
  const upcoming = Array.from({ length: 7 }, (_, i) => addDaysCivil(today, i + 1)).map((d) => ({
    date: d,
    count: rows.filter((r) => r.c.dueOn === d).length,
  }));
  const toDto = (r: (typeof rows)[number]): FlashcardDto => ({
    id: r.c.id,
    front: r.c.front,
    back: r.c.back,
    subjectName: r.subjectName,
    lessonId: r.c.lessonId,
    lessonTitle: r.lessonTitle,
    reps: r.c.reps,
    intervalDays: r.c.intervalDays,
    dueOn: r.c.dueOn,
  });
  return {
    today,
    due: due.slice(0, 60).map(toDto),
    dueCount: due.length,
    total: rows.length,
    reviewedToday: reviewed.filter((r) => todayInTimezone(profile.timezone, new Date(r.at)) === today).length,
    nextDueOn: rows.find((r) => r.c.dueOn > today)?.c.dueOn ?? null,
    bySubject: [...bySubject].map(([subjectName, v]) => ({ subjectName, ...v })),
    upcoming,
  };
}

export async function gradeCard(
  db: Db,
  userId: string,
  cardId: string,
  grade: Grade,
): Promise<RewardDto & { nextDueOn: string }> {
  const card = (
    await db
      .select()
      .from(flashcards)
      .where(and(eq(flashcards.id, cardId), eq(flashcards.userId, userId)))
      .limit(1)
  )[0];
  if (!card) throw notFound('Cartão não encontrado.');
  const profile = await getProfile(db, userId);
  const today = todayInTimezone(profile.timezone);
  if (card.dueOn > today)
    throw new HttpError(409, 'not_due', 'Este cartão ainda não está devido para revisão.');
  const s = schedule(card, grade);
  const nextDueOn = addDaysCivil(today, s.intervalDays);
  await db
    .update(flashcards)
    .set({
      intervalDays: s.intervalDays,
      ease: s.ease,
      reps: s.reps,
      lapses: sql`${flashcards.lapses} + ${s.lapse}`,
      dueOn: nextDueOn,
      lastReviewedAt: nowIso(),
    })
    .where(eq(flashcards.id, cardId));
  const g = await grant(db, userId, {
    kind: 'flashcard_review',
    resourceType: 'flashcard',
    resourceId: cardId,
    dedupeKey: `flash:${cardId}:${today}:${card.reps}:${grade === 'again' ? card.lapses : 'ok'}`,
    xp: grade === 'again' ? 0 : 2,
  });
  return { xp: g.xp, coins: 0, crystals: 0, achievements: await evaluateAchievements(db, userId), nextDueOn };
}
