/**
 * Mapa da Jornada e Observatório — visões derivadas exclusivamente de dados persistidos.
 * Etapas de módulos ainda não entregues aparecem bloqueadas com a versão prevista (sem progresso fictício).
 */
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { editais, oracleConversations, oracleMessages } from '../db/schema.js';
import { getProfile } from './profile.js';
import { listContests } from './contests.js';
import { getSyllabus } from './editais.js';
import { daysBetweenCivil, todayInTimezone } from './dashboard.js';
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
      description: 'Disponibilidade, data da prova e distribuição do estudo por disciplina.',
      release: 'v0.4',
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
        { title: 'Gerar e aprovar o plano adaptativo', done: false, available: false, href: null },
      ],
    },
    {
      key: 'fundamentos',
      title: 'Fundamentos',
      description: 'Primeiras aulas completas de cada disciplina, do básico ao avançado.',
      release: 'v0.5',
      missions: [{ title: 'Concluir a primeira aula', done: false, available: false, href: null }],
    },
    {
      key: 'disciplinas',
      title: 'Disciplinas do Edital',
      description: `Cobertura do programa: ${topics} tópicos aprovados.`,
      release: 'v0.5',
      missions: [{ title: 'Estudar 25% dos tópicos do edital', done: false, available: false, href: null }],
    },
    {
      key: 'questoes',
      title: 'Questões de Bancas',
      description: 'Treino com questões da banca e similares, com correção comentada.',
      release: 'v0.6',
      missions: [{ title: 'Resolver 100 questões', done: false, available: false, href: null }],
    },
    {
      key: 'revisoes',
      title: 'Revisões',
      description: 'Revisões espaçadas e flashcards dos tópicos estudados.',
      release: 'v0.7',
      missions: [{ title: 'Fazer a primeira revisão programada', done: false, available: false, href: null }],
    },
    {
      key: 'simulados',
      title: 'Simulados',
      description: 'Provas completas no formato, duração e critérios do edital.',
      release: 'v0.7',
      missions: [{ title: 'Completar o primeiro simulado', done: false, available: false, href: null }],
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
  return {
    periodDays: days,
    oracleQuestions: msgs.length,
    oracleDays: dayKeys.size,
    oracleStreak: streak,
    oracleByDay: [...byDay.entries()].map(([date, count]) => ({ date, count })),
    questionsAnswered: null,
    accuracy: null,
    studyMinutes: null,
    topicsStudied: 0,
    topicsTotal: syllabus?.subjects.reduce((a, s) => a + s.topics.length, 0) ?? 0,
    subjects: (syllabus?.subjects ?? []).map((s) => ({
      name: s.name,
      topics: s.topics.length,
      weight: s.weight,
      questions: s.questions,
    })),
  };
}
