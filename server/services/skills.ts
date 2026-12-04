/**
 * Árvore de Habilidades: maestria por tópico do edital, derivada de atividades reais.
 *  Nível 1 (Aprendiz): aula que cobre o tópico concluída.
 *  Nível 2 (Praticante): ≥ 70% na avaliação dessa aula.
 *  Nível 3 (Mestre): nível 2 e ≥ 80% dos flashcards da aula com 2+ revisões bem-sucedidas.
 */
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { attempts, flashcards, lessonProgress, lessons } from '../db/schema.js';
import { getSyllabus } from './editais.js';
import type { SkillsDto } from '../../shared/api.js';

export async function getSkills(db: Db, userId: string): Promise<SkillsDto> {
  const syl = await getSyllabus(db, userId);
  if (!syl) return { topics: {} };
  const ids = syl.subjects.map((s) => s.id);
  const ls = ids.length
    ? await db
        .select({ id: lessons.id, subjectId: lessons.subjectId, topicsJson: lessons.topicsJson })
        .from(lessons)
        .where(and(inArray(lessons.subjectId, ids), eq(lessons.ownerId, userId)))
    : [];
  const lids = ls.map((l) => l.id);
  const done = new Set(
    lids.length
      ? (
          await db
            .select({ id: lessonProgress.lessonId })
            .from(lessonProgress)
            .where(
              and(
                eq(lessonProgress.userId, userId),
                isNotNull(lessonProgress.completedAt),
                inArray(lessonProgress.lessonId, lids),
              ),
            )
        ).map((r) => r.id)
      : [],
  );
  const best = new Map<string, number>();
  if (lids.length)
    for (const a of await db
      .select({ lessonId: attempts.lessonId, s: attempts.scorePct })
      .from(attempts)
      .where(
        and(
          eq(attempts.userId, userId),
          eq(attempts.kind, 'licao'),
          isNotNull(attempts.submittedAt),
          inArray(attempts.lessonId, lids),
        ),
      ))
      if (a.lessonId) best.set(a.lessonId, Math.max(best.get(a.lessonId) ?? 0, a.s ?? 0));
  const cards = lids.length
    ? await db
        .select({ lessonId: flashcards.lessonId, reps: flashcards.reps })
        .from(flashcards)
        .where(and(eq(flashcards.userId, userId), inArray(flashcards.lessonId, lids)))
    : [];
  const levelOf = (lessonId: string) => {
    if (!done.has(lessonId)) return 0;
    if ((best.get(lessonId) ?? 0) < 0.7) return 1;
    const c = cards.filter((x) => x.lessonId === lessonId);
    return c.length && c.filter((x) => x.reps >= 2).length / c.length >= 0.8 ? 3 : 2;
  };
  const topics: SkillsDto['topics'] = {};
  for (const s of syl.subjects)
    for (const t of s.topics) {
      const covering = ls.filter(
        (l) => l.subjectId === s.id && (JSON.parse(l.topicsJson) as string[]).includes(t.label),
      );
      const levels = covering
        .map((l) => ({ id: l.id, level: levelOf(l.id) }))
        .sort((a, b) => b.level - a.level);
      topics[t.id] = {
        level: levels[0]?.level ?? 0,
        lessonId: levels[0]?.id ?? null,
        bestScore: levels[0] ? (best.get(levels[0].id) ?? null) : null,
      };
    }
  return { topics };
}
