/**
 * Reaproveitamento de curso entre concursos (D023).
 * Disciplinas equivalentes (ex.: Português em dois editais) podem receber a cópia de um curso já estruturado e
 * gerado em outro concurso do mesmo usuário — sem chamar a IA. A cópia leva módulos, planos, aulas escritas,
 * vídeos, leituras e o progresso nas etapas; os tópicos do novo edital sem correspondência são informados e
 * ficam num módulo próprio para serem gerados depois.
 */
import { and, asc, eq, inArray, ne } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  contests,
  courseModules,
  courseSubjects,
  lessonProgress,
  lessonReadings,
  lessons,
  lessonVideos,
  positions,
  syllabusSubjects,
  syllabusTopics,
} from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { audit } from './audit.js';
import { sameSubject, tokenSimilarity, topicCoverage } from '../../shared/domain/subject-match.js';
import type { CourseReuseDto } from '../../shared/api.js';

const parse = <T>(s: string | null, fb: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fb;
  } catch {
    return fb;
  }
};

interface SourceSubject {
  id: string;
  name: string;
  positionId: string;
  agency: string;
  positionName: string;
}

/** Disciplinas com curso pronto nos OUTROS concursos do usuário. */
async function readySubjectsElsewhere(
  db: Db,
  userId: string,
  exceptPositionId: string,
): Promise<SourceSubject[]> {
  return db
    .select({
      id: syllabusSubjects.id,
      name: syllabusSubjects.name,
      positionId: positions.id,
      agency: contests.agency,
      positionName: positions.name,
    })
    .from(syllabusSubjects)
    .innerJoin(positions, eq(positions.id, syllabusSubjects.positionId))
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .innerJoin(courseSubjects, eq(courseSubjects.subjectId, syllabusSubjects.id))
    .where(
      and(
        eq(contests.ownerId, userId),
        ne(positions.id, exceptPositionId),
        eq(courseSubjects.status, 'ready'),
      ),
    );
}

async function topicsOf(db: Db, subjectIds: string[]) {
  if (!subjectIds.length) return new Map<string, string[]>();
  const rows = await db
    .select({ subjectId: syllabusTopics.subjectId, label: syllabusTopics.label })
    .from(syllabusTopics)
    .where(inArray(syllabusTopics.subjectId, subjectIds))
    .orderBy(asc(syllabusTopics.sortOrder));
  const m = new Map<string, string[]>();
  for (const r of rows) m.set(r.subjectId, [...(m.get(r.subjectId) ?? []), r.label]);
  return m;
}

async function lessonTopics(db: Db, subjectIds: string[]) {
  if (!subjectIds.length) return new Map<string, { topics: string[]; lessons: number; ready: number }>();
  const rows = await db
    .select({
      subjectId: lessons.subjectId,
      topicsJson: lessons.topicsJson,
      title: lessons.title,
      status: lessons.status,
    })
    .from(lessons)
    .where(inArray(lessons.subjectId, subjectIds));
  const m = new Map<string, { topics: string[]; lessons: number; ready: number }>();
  for (const r of rows) {
    const cur = m.get(r.subjectId) ?? { topics: [], lessons: 0, ready: 0 };
    cur.topics.push(...parse<string[]>(r.topicsJson, []), r.title);
    cur.lessons++;
    if (r.status === 'ready') cur.ready++;
    m.set(r.subjectId, cur);
  }
  return m;
}

/**
 * Para cada disciplina-alvo ainda sem curso, a melhor origem equivalente (se houver).
 * Critério determinístico: nome equivalente (sameSubject); desempate pela similaridade e por aulas escritas.
 */
export async function reuseCandidates(
  db: Db,
  userId: string,
  positionId: string,
  targets: Array<{ id: string; name: string }>,
): Promise<Map<string, CourseReuseDto>> {
  const out = new Map<string, CourseReuseDto>();
  if (!targets.length) return out;
  const sources = await readySubjectsElsewhere(db, userId, positionId);
  if (!sources.length) return out;
  const matches = targets
    .map((t) => {
      const best = sources
        .filter((s) => sameSubject(t.name, s.name))
        .sort((a, b) => tokenSimilarity(t.name, b.name) - tokenSimilarity(t.name, a.name))[0];
      return best ? { t, s: best } : null;
    })
    .filter((x): x is { t: { id: string; name: string }; s: SourceSubject } => !!x);
  if (!matches.length) return out;
  const tTopics = await topicsOf(
    db,
    matches.map((m) => m.t.id),
  );
  const sInfo = await lessonTopics(db, [...new Set(matches.map((m) => m.s.id))]);
  for (const { t, s } of matches) {
    const info = sInfo.get(s.id);
    if (!info?.lessons) continue;
    const cov = topicCoverage(tTopics.get(t.id) ?? [], info.topics);
    out.set(t.id, {
      sourceSubjectId: s.id,
      sourceSubjectName: s.name,
      sourceContest: `${s.agency} — ${s.positionName}`,
      lessons: info.lessons,
      lessonsReady: info.ready,
      topicsCovered: cov.covered,
      topicsTotal: cov.total,
      missingTopics: cov.missing.slice(0, 30),
    });
  }
  return out;
}

async function ownedSubjectRow(db: Db, userId: string, subjectId: string) {
  const r = await db
    .select({ id: syllabusSubjects.id, name: syllabusSubjects.name, positionId: positions.id })
    .from(syllabusSubjects)
    .innerJoin(positions, eq(positions.id, syllabusSubjects.positionId))
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(and(eq(syllabusSubjects.id, subjectId), eq(contests.ownerId, userId)))
    .limit(1);
  if (!r[0]) throw new HttpError(404, 'not_found', 'Disciplina não encontrada.');
  return r[0];
}

/** Copia o curso da disciplina de origem para a disciplina-alvo (mesmo usuário, concursos diferentes). */
export async function reuseCourse(db: Db, userId: string, targetId: string, sourceId: string) {
  const target = await ownedSubjectRow(db, userId, targetId);
  const source = await ownedSubjectRow(db, userId, sourceId);
  if (target.positionId === source.positionId)
    throw new HttpError(422, 'same_contest', 'Escolha uma disciplina de outro concurso.');
  if (!sameSubject(target.name, source.name))
    throw new HttpError(422, 'not_equivalent', 'As disciplinas não são equivalentes.');
  const srcCourse = (await db.select().from(courseSubjects).where(eq(courseSubjects.subjectId, sourceId)))[0];
  if (srcCourse?.status !== 'ready')
    throw new HttpError(409, 'source_not_ready', 'O curso de origem ainda não está pronto.');
  const now = nowIso();
  // Reserva a disciplina-alvo: só copia se ela ainda não tem curso (nunca sobrescreve conteúdo gerado).
  const claimed = await db
    .insert(courseSubjects)
    .values({ subjectId: targetId, ownerId: userId, status: 'generating', startedAt: now, updatedAt: now })
    .onConflictDoNothing()
    .returning({ id: courseSubjects.subjectId });
  if (!claimed.length) {
    const cur = (await db.select().from(courseSubjects).where(eq(courseSubjects.subjectId, targetId)))[0];
    if (cur?.status !== 'failed')
      throw new HttpError(409, 'course_exists', 'Esta disciplina já tem um curso. Nada foi alterado.');
    const old = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.subjectId, targetId));
    if (old.length)
      throw new HttpError(409, 'course_exists', 'Esta disciplina já tem aulas. Nada foi alterado.');
    await db
      .update(courseSubjects)
      .set({ status: 'generating', startedAt: now, error: null, updatedAt: now })
      .where(eq(courseSubjects.subjectId, targetId));
  }

  try {
    const mods = await db
      .select()
      .from(courseModules)
      .where(eq(courseModules.subjectId, sourceId))
      .orderBy(asc(courseModules.sortOrder));
    const ls = await db.select().from(lessons).where(eq(lessons.subjectId, sourceId));
    const lessonIds = ls.map((l) => l.id);
    const vids = lessonIds.length
      ? await db.select().from(lessonVideos).where(inArray(lessonVideos.lessonId, lessonIds))
      : [];
    const reads = lessonIds.length
      ? await db.select().from(lessonReadings).where(inArray(lessonReadings.lessonId, lessonIds))
      : [];
    const prog = lessonIds.length
      ? await db
          .select()
          .from(lessonProgress)
          .where(and(eq(lessonProgress.userId, userId), inArray(lessonProgress.lessonId, lessonIds)))
      : [];
    const tTopics = (await topicsOf(db, [targetId])).get(targetId) ?? [];
    const cov = topicCoverage(
      tTopics,
      ls.flatMap((l) => [...parse<string[]>(l.topicsJson, []), l.title]),
    );

    await db.transaction(async (tx) => {
      const modMap = new Map<string, string>();
      for (const m of mods) {
        const id = newId();
        modMap.set(m.id, id);
        await tx.insert(courseModules).values({ ...m, id, subjectId: targetId, ownerId: userId });
      }
      const lessonMap = new Map<string, string>();
      for (const l of ls) {
        const id = newId();
        lessonMap.set(l.id, id);
        await tx.insert(lessons).values({
          ...l,
          id,
          subjectId: targetId,
          moduleId: modMap.get(l.moduleId)!,
          ownerId: userId,
          // A avaliação é refeita para o novo concurso (questões ficam vinculadas à disciplina de origem).
          quizStatus: 'none',
          quizStartedAt: null,
          quizError: null,
          status: l.status === 'generating' ? (l.contentJson ? 'ready' : 'planned') : l.status,
          createdAt: now,
          updatedAt: now,
        });
      }
      if (vids.length)
        await tx
          .insert(lessonVideos)
          .values(vids.map((v) => ({ ...v, id: newId(), lessonId: lessonMap.get(v.lessonId)! })));
      if (reads.length)
        await tx
          .insert(lessonReadings)
          .values(reads.map((r) => ({ ...r, id: newId(), lessonId: lessonMap.get(r.lessonId)! })));
      if (prog.length)
        await tx
          .insert(lessonProgress)
          .values(prog.map((p) => ({ ...p, lessonId: lessonMap.get(p.lessonId)!, updatedAt: now })));
      // Tópicos do novo edital sem correspondência: módulo próprio, com aulas planejadas (geração sob demanda).
      if (cov.missing.length) {
        const mid = newId();
        await tx.insert(courseModules).values({
          id: mid,
          ownerId: userId,
          subjectId: targetId,
          title: 'Tópicos exclusivos deste edital',
          summary: 'Tópicos do programa deste concurso que não estavam no curso reaproveitado.',
          sortOrder: mods.length,
        });
        for (let i = 0; i < cov.missing.length; i += 3) {
          const group = cov.missing.slice(i, i + 3);
          await tx.insert(lessons).values({
            id: newId(),
            ownerId: userId,
            subjectId: targetId,
            moduleId: mid,
            sortOrder: i / 3,
            title: group.join('; ').slice(0, 150),
            topicsJson: JSON.stringify(group),
            objectivesJson: JSON.stringify(group.map((t) => `Compreender e aplicar: ${t}`.slice(0, 230))),
            prerequisitesJson: '[]',
            planJson: JSON.stringify([
              { kind: 'introducao', title: 'Introdução e contextualização', description: '', minutes: 5 },
              { kind: 'teoria', title: 'Conteúdo teórico', description: '', minutes: 20 },
              { kind: 'exemplos', title: 'Exemplos e aplicações', description: '', minutes: 7 },
              { kind: 'video', title: 'Videoaula recomendada', description: '', minutes: 7 },
              { kind: 'exercicios', title: 'Exercícios guiados', description: '', minutes: 3 },
              { kind: 'avaliacao', title: 'Avaliação da aula', description: '', minutes: 3 },
            ]),
            durationMin: 45,
            updatedAt: now,
          });
        }
      }
      const warnings = [
        `Curso reaproveitado de ${source.name} (outro concurso seu), sem uso de IA.`,
        ...(cov.missing.length
          ? [
              `${cov.missing.length} tópico(s) deste edital não estavam no curso de origem e foram reunidos em "Tópicos exclusivos deste edital".`,
            ]
          : []),
      ];
      await tx
        .update(courseSubjects)
        .set({
          status: 'ready',
          error: null,
          model: srcCourse.model,
          promptVersion: `reaproveitado:${srcCourse.promptVersion ?? ''}`.slice(0, 80),
          warningsJson: JSON.stringify(warnings),
          updatedAt: nowIso(),
        })
        .where(eq(courseSubjects.subjectId, targetId));
    });
    await audit(db, {
      actorId: userId,
      action: 'course.reused',
      resourceType: 'subject',
      resourceId: targetId,
    });
    return { lessons: ls.length, missing: cov.missing.length };
  } catch (err) {
    // Falha antes do commit: libera a disciplina-alvo para nova tentativa.
    await db
      .delete(courseSubjects)
      .where(and(eq(courseSubjects.subjectId, targetId), eq(courseSubjects.status, 'generating')));
    throw err;
  }
}
