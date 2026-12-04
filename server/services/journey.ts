/**
 * Mapa da Jornada e Observatório — visões derivadas exclusivamente de dados persistidos.
 * Etapas de módulos ainda não entregues aparecem bloqueadas com a versão prevista (sem progresso fictício).
 */
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  attemptAnswers,
  attempts,
  editais,
  flashcards,
  lessonProgress,
  lessons,
  oracleConversations,
  oracleMessages,
  questions,
} from '../db/schema.js';
import { isNotNull, sql } from 'drizzle-orm';
import { getProfile } from './profile.js';
import { listContests } from './contests.js';
import { getSyllabus } from './editais.js';
import { daysBetweenCivil, todayInTimezone } from './dashboard.js';
import { getAcademia } from './academia.js';
import { computeMetrics } from './rewards.js';
import type { JourneyDto, JourneyStop, ObservatoryDto } from '../../shared/api.js';

export async function getJourney(db: Db, userId: string, now = new Date()): Promise<JourneyDto> {
  const profile = await getProfile(db, userId);
  const contestsList = await listContests(db, userId);
  const primary = contestsList.find((c) => c.isPrimary) ?? null;
  const syllabus = primary ? await getSyllabus(db, userId, primary.positionId) : null;
  const today = todayInTimezone(profile.timezone, now);
  const daysUntilExam = primary?.examDate ? daysBetweenCivil(today, primary.examDate) : null;
  const editalRows = primary
    ? await db
        .select({ status: editais.status })
        .from(editais)
        .where(and(eq(editais.ownerId, userId), eq(editais.positionId, primary.positionId)))
        .orderBy(desc(editais.createdAt))
    : [];
  const hasSyllabus = (syllabus?.subjects.length ?? 0) > 0;
  const topics = syllabus?.subjects.reduce((a, s) => a + s.topics.length, 0) ?? 0;
  const isCurrent = syllabus?.isCurrent ?? null;
  const hasAvailability = !!profile.availability && profile.availability.minutesByWeekday.some((m) => m > 0);
  const academia = await getAcademia(db, userId);
  const m = await computeMetrics(db, userId, profile.timezone);
  const structured = academia.subjects.filter((x) => x.status === 'ready').length;
  const totalLessons = academia.plans.length;
  const lessonsDone = academia.plans.filter((p) => p.done).length;
  const quarter = totalLessons > 0 && lessonsDone / totalLessons >= 0.25;

  const stops: JourneyStop[] = [
    {
      key: 'edital',
      title: 'Análise do Edital',
      description:
        'Importe o edital (vigente ou anterior), confira o que o Escriba leu e aprove o programa do seu cargo.',
      release: null,
      missions: [
        {
          title: 'Cadastrar o concurso e o cargo',
          done: !!primary,
          available: true,
          href: '/app/concursos/novo',
        },
        {
          title: 'Importar o edital no Arquivo Real',
          done: editalRows.some((e) => e.status !== 'canceled'),
          available: !!primary,
          href: '/app/editais',
        },
        {
          title: 'Conferir e aprovar o programa',
          done: hasSyllabus,
          available: editalRows.some((e) => e.status === 'review'),
          href: '/app/editais',
        },
      ],
    },
    {
      key: 'plano',
      title: 'Planejamento',
      description: 'Disponibilidade, data da prova e estrutura dos cursos por disciplina.',
      release: null,
      missions: [
        {
          title: 'Informar a disponibilidade semanal',
          done: hasAvailability,
          available: true,
          href: '/app/configuracoes',
        },
        {
          title: isCurrent === false ? 'Edital anterior: data da prova em aberto' : 'Definir a data da prova',
          done: isCurrent === false || !!primary?.examDate,
          available: !!primary,
          href: '/app/editais',
        },
        {
          title: 'Estruturar os cursos na Academia',
          done: academia.subjects.length > 0 && structured === academia.subjects.length,
          available: hasSyllabus,
          href: '/app/academia',
        },
      ],
    },
    {
      key: 'fundamentos',
      title: 'Fundamentos',
      description: 'Primeiras aulas completas de cada disciplina, do básico ao avançado.',
      release: null,
      missions: [
        {
          title: 'Concluir a primeira aula',
          done: m.lessons >= 1,
          available: structured > 0,
          href: '/app/academia',
        },
        {
          title: 'Fazer a primeira avaliação de aula',
          done: m.assessments >= 1,
          available: structured > 0,
          href: '/app/questoes',
        },
      ],
    },
    {
      key: 'disciplinas',
      title: 'Disciplinas do Edital',
      description: `Cobertura do programa: ${topics} tópicos aprovados, ${totalLessons} aulas planejadas.`,
      release: null,
      missions: [
        {
          title: `Concluir 25% das aulas (${lessonsDone}/${totalLessons || '—'})`,
          done: quarter,
          available: totalLessons > 0,
          href: '/app/academia',
        },
        {
          title: 'Concluir um módulo completo',
          done: m.modules >= 1,
          available: totalLessons > 0,
          href: '/app/academia',
        },
      ],
    },
    {
      key: 'questoes',
      title: 'Questões de Bancas',
      description: 'Treino com questões no estilo da banca, com correção comentada.',
      release: null,
      missions: [
        {
          title: `Resolver 100 questões (${Math.min(m.answered, 100)}/100)`,
          done: m.answered >= 100,
          available: structured > 0,
          href: '/app/questoes',
        },
      ],
    },
    {
      key: 'revisoes',
      title: 'Revisões',
      description: 'Revisões espaçadas, flashcards e o Bestiário de Erros.',
      release: null,
      missions: [
        {
          title: `Revisar 50 flashcards (${Math.min(m.reviews, 50)}/50)`,
          done: m.reviews >= 50,
          available: m.lessons > 0 || m.reviews > 0,
          href: '/app/revisoes',
        },
        {
          title: 'Derrotar 10 monstros do Bestiário',
          done: m.defeated >= 10,
          available: m.answered > 0,
          href: '/app/erros',
        },
      ],
    },
    {
      key: 'simulados',
      title: 'Simulados',
      description: 'Provas no formato, duração e critérios do edital.',
      release: null,
      missions: [
        {
          title: 'Completar o primeiro simulado',
          done: m.simulados >= 1,
          available: m.answered > 0,
          href: '/app/simulados',
        },
      ],
    },
    {
      key: 'reta_final',
      title: 'Reta Final',
      description: 'Últimos 30 dias antes da prova: revisão geral e simulados.',
      release: null,
      missions: [
        {
          title:
            daysUntilExam === null
              ? 'Aguardando a data da prova'
              : daysUntilExam <= 30
                ? 'Reta final em andamento'
                : `Começa em ${daysUntilExam - 30} dias`,
          done: false,
          available: daysUntilExam !== null && daysUntilExam <= 30 && daysUntilExam >= 0,
          href: null,
        },
      ],
    },
    {
      key: 'aprovacao',
      title: 'Aprovação',
      description: 'O dia da prova: a arena final.',
      release: null,
      missions: [
        {
          title: primary?.examDate
            ? `Prova em ${primary.examDate.split('-').reverse().join('/')}`
            : 'Data da prova a definir',
          done: false,
          available: false,
          href: null,
        },
      ],
    },
  ].map((s) => {
    const done = s.missions.length > 0 && s.missions.every((m) => m.done);
    return { ...s, status: done ? 'done' : 'locked' } as JourneyStop;
  });
  const firstOpen = stops.findIndex((s) => s.status !== 'done');
  if (firstOpen >= 0) stops[firstOpen]!.status = 'current';

  return {
    contest: primary
      ? {
          agency: primary.agency,
          positionName: primary.positionName,
          boardName: primary.boardName,
          examDate: primary.examDate,
          daysUntilExam,
          isCurrent,
        }
      : null,
    stops,
    progress: { done: stops.filter((s) => s.status === 'done').length, total: stops.length },
  };
}

/** Observatório: indicadores do período a partir de eventos registrados. */
export async function getObservatory(
  db: Db,
  userId: string,
  days: number,
  now = new Date(),
): Promise<ObservatoryDto> {
  const profile = await getProfile(db, userId);
  const since = new Date(now.getTime() - days * 86400_000).toISOString();
  const convs = await db
    .select({ id: oracleConversations.id })
    .from(oracleConversations)
    .where(eq(oracleConversations.userId, userId));
  const msgs = convs.length
    ? await db
        .select({ createdAt: oracleMessages.createdAt })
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
    : [];
  const dayKeys = new Set(msgs.map((m) => todayInTimezone(profile.timezone, new Date(m.createdAt))));
  // Sequência de dias consecutivos (até hoje) com consultas ao Oráculo.
  let streak = 0;
  for (let d = new Date(now); ; d = new Date(d.getTime() - 86400_000)) {
    if (dayKeys.has(todayInTimezone(profile.timezone, d))) streak++;
    else if (streak > 0 || todayInTimezone(profile.timezone, d) !== todayInTimezone(profile.timezone, now))
      break;
    if (streak > days) break;
  }
  const byDay = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--)
    byDay.set(todayInTimezone(profile.timezone, new Date(now.getTime() - i * 86400_000)), 0);
  for (const m of msgs) {
    const k = todayInTimezone(profile.timezone, new Date(m.createdAt));
    if (byDay.has(k)) byDay.set(k, (byDay.get(k) ?? 0) + 1);
  }
  const syllabus = await getSyllabus(db, userId);
  const subjectIds = syllabus?.subjects.map((x) => x.id) ?? [];
  const ans = await db
    .select({
      s: questions.subjectId,
      correct: attemptAnswers.correct,
      at: attempts.submittedAt,
      d: attempts.durationSec,
      aid: attempts.id,
    })
    .from(attemptAnswers)
    .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
    .innerJoin(questions, eq(questions.id, attemptAnswers.questionId))
    .where(
      and(
        eq(attempts.userId, userId),
        isNotNull(attempts.submittedAt),
        isNotNull(attemptAnswers.chosenIndex),
        gte(attempts.submittedAt, since),
      ),
    );
  const ls = subjectIds.length
    ? await db
        .select({
          id: lessons.id,
          s: lessons.subjectId,
          topicsJson: lessons.topicsJson,
          durationMin: lessons.durationMin,
        })
        .from(lessons)
        .where(inArray(lessons.subjectId, subjectIds))
    : [];
  const prog = ls.length
    ? await db
        .select({
          id: lessonProgress.lessonId,
          completedAt: lessonProgress.completedAt,
          steps: lessonProgress.stepsJson,
        })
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
  const done = new Set(prog.filter((p) => p.completedAt).map((p) => p.id));
  // Tempo estimado no período: etapas de aula + duração das avaliações entregues.
  const stepMinutes = prog.reduce((acc, p) => {
    const l = ls.find((x) => x.id === p.id);
    return acc + ((JSON.parse(p.steps) as string[]).length * (l?.durationMin ?? 49)) / 8;
  }, 0);
  const attemptSecs = new Map<string, number>();
  for (const a of ans) attemptSecs.set(a.aid, a.d ?? 0);
  const studyMinutes = Math.round(stepMinutes + [...attemptSecs.values()].reduce((x, y) => x + y, 0) / 60);
  const weeks = Math.max(1, Math.ceil(days / 7));
  const weekly = Array.from({ length: Math.min(weeks, 13) }, (_, i) => {
    const from = now.getTime() - (Math.min(weeks, 13) - i) * 7 * 86400_000;
    const to = from + 7 * 86400_000;
    const w = ans.filter((a) => a.at && Date.parse(a.at) >= from && Date.parse(a.at) < to);
    return {
      label: `Sem ${i + 1}`,
      answered: w.length,
      accuracy: w.length ? w.filter((x) => x.correct).length / w.length : null,
    };
  });
  const due = Number(
    (
      await db
        .select({ n: sql<number>`count(*)` })
        .from(flashcards)
        .where(
          and(
            eq(flashcards.userId, userId),
            sql`${flashcards.dueOn} <= ${todayInTimezone(profile.timezone, now)}`,
          ),
        )
    )[0]?.n ?? 0,
  );
  const subjectsOut = (syllabus?.subjects ?? []).map((sub) => {
    const sa = ans.filter((a) => a.s === sub.id);
    const sl = ls.filter((l) => l.s === sub.id);
    const labels = new Set(sub.topics.map((t) => t.label));
    const covered = new Set<string>();
    for (const l of sl)
      if (done.has(l.id))
        for (const t of JSON.parse(l.topicsJson) as string[]) if (labels.has(t)) covered.add(t);
    return {
      name: sub.name,
      topics: sub.topics.length,
      weight: sub.weight,
      questions: sub.questions,
      answered: sa.length,
      wrong: sa.filter((a) => !a.correct).length,
      accuracy: sa.length ? sa.filter((a) => a.correct).length / sa.length : null,
      lessonsDone: sl.filter((l) => done.has(l.id)).length,
      lessonsTotal: sl.length,
      topicsCovered: covered.size,
    };
  });
  const attention: ObservatoryDto['attention'] = [];
  for (const sub of subjectsOut
    .filter((x) => x.accuracy !== null && x.answered >= 5 && x.accuracy < 0.7)
    .sort((a, b) => a.accuracy! - b.accuracy!)
    .slice(0, 3))
    attention.push({
      label: sub.name,
      detail: `${Math.round(sub.accuracy! * 100)}% de acerto em ${sub.answered} questões`,
      href: '/app/erros',
    });
  if (due > 0)
    attention.push({
      label: 'Revisões devidas',
      detail: `${due} flashcard(s) aguardando revisão`,
      href: '/app/revisoes',
    });
  const pendingStarted = prog.filter((p) => !p.completedAt).length;
  if (pendingStarted > 0)
    attention.push({
      label: 'Aulas em andamento',
      detail: `${pendingStarted} aula(s) iniciada(s) e não concluída(s)`,
      href: '/app/academia',
    });
  return {
    periodDays: days,
    oracleQuestions: msgs.length,
    oracleDays: dayKeys.size,
    oracleStreak: streak,
    oracleByDay: [...byDay.entries()].map(([date, count]) => ({ date, count })),
    questionsAnswered: ans.length,
    accuracy: ans.length ? ans.filter((a) => a.correct).length / ans.length : null,
    studyMinutes: studyMinutes > 0 ? studyMinutes : null,
    topicsStudied: subjectsOut.reduce((x, y) => x + y.topicsCovered, 0),
    wrong: ans.length ? ans.filter((a) => !a.correct).length : null,
    weekly,
    attention,
    dueReviews: due,
    topicsTotal: syllabus?.subjects.reduce((a, s) => a + s.topics.length, 0) ?? 0,
    subjects: subjectsOut,
  };
}
