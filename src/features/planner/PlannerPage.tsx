import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useIncidence } from '@/features/bancas/provas';
import { WEEKDAYS } from '@shared/schemas/profile';
import { errorMessage } from '@/lib/api';
import { useDashboard, useProfile } from '@/lib/session';
import { useMissions } from '@/lib/academia';
import { MissionList } from '@/features/gamification/MissionList';
import { oracleLink, useSyllabus } from '@/lib/syllabus';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite, HeroSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { agendaFor, fmtMinutes, type AgendaBlock } from '@shared/domain/plan';
import type { PlanModeId } from '@shared/api';
import { PlanVersions, plannedFrom, usePlans } from './PlanVersions';

const KIND: Record<AgendaBlock['kind'], { icon: IconName; bg: string; verb: string }> = {
  Teoria: {
    icon: 'books',
    bg: 'bg-[#dbe8f7] border-blue-dark',
    verb: 'Explique do básico ao avançado, com exemplos e pegadinhas de prova,',
  },
  Exercícios: {
    icon: 'swords',
    bg: 'bg-[#f8dcdc] border-ruby-dark',
    verb: 'Crie 5 questões de treino (inéditas, com gabarito comentado) sobre',
  },
  Revisão: {
    icon: 'cycle',
    bg: 'bg-[#e9e0fb] border-violet-dark',
    verb: 'Faça uma revisão rápida em tópicos e 5 flashcards de',
  },
};
const PRIORITY_TONE = { Alta: 'danger', Média: 'warning', Baixa: 'success' } as const;

function civilToday(tz: string): { iso: string; date: Date } {
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return { iso, date: new Date(Date.UTC(y, m - 1, d)) };
}

function Calendar({
  minutesByWeekday,
  todayIso,
  examDate,
}: {
  minutesByWeekday: number[];
  todayIso: string;
  examDate: string | null;
}) {
  const [y0, m0] = todayIso.split('-').map(Number) as [number, number];
  const [offset, setOffset] = useState(0);
  const first = new Date(Date.UTC(y0, m0 - 1 + offset, 1));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const title = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    first,
  );
  const cells: Array<{ day: number; iso: string; wd: number } | null> = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => {
      const d = i + 1;
      return {
        day: d,
        iso: `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        wd: (lead + i) % 7,
      };
    }),
  ];
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <button
          type="button"
          className="hud-btn h-8 min-h-0 w-8"
          onClick={() => setOffset((o) => o - 1)}
          aria-label="Mês anterior"
        >
          <PixelIcon name="arrowleft" size={16} />
        </button>
        <p className="font-display text-lg font-bold">{title}</p>
        <button
          type="button"
          className="hud-btn h-8 min-h-0 w-8"
          onClick={() => setOffset((o) => o + 1)}
          aria-label="Próximo mês"
        >
          <PixelIcon name="arrowright" size={16} />
        </button>
      </div>
      <div
        className="grid grid-cols-7 gap-0.5 text-center text-xs"
        role="list"
        aria-label={`Calendário de ${title}`}
      >
        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
          <span
            key={d}
            role="presentation"
            aria-hidden="true"
            className="font-display font-bold text-ruby-dark"
          >
            {d}
          </span>
        ))}
        {cells.map((c, i) =>
          c ? (
            <span
              key={c.iso}
              role="listitem"
              aria-label={`Dia ${c.day}${c.iso === todayIso ? ', hoje' : ''}${c.iso === examDate ? ', dia da prova' : ''}${(minutesByWeekday[c.wd] ?? 0) > 0 ? ', estudo planejado' : ', descanso'}`}
              className={cn(
                'border-2 py-0.5 font-semibold',
                c.iso === examDate
                  ? 'border-outline bg-ruby text-parchment'
                  : c.iso === todayIso
                    ? 'border-outline bg-gold'
                    : c.iso < todayIso
                      ? 'border-parchment-3 bg-[#efe5cb] text-ink-soft'
                      : (minutesByWeekday[c.wd] ?? 0) > 0
                        ? 'border-emerald-dark/50 bg-[#cfe9d3]'
                        : 'border-parchment-3 bg-[#e5dcc6] text-ink-soft',
              )}
            >
              {c.day}
            </span>
          ) : (
            <span key={`e${i}`} aria-hidden="true" />
          ),
        )}
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[0.7rem]">
        {[
          ['bg-gold', 'Hoje'],
          ['bg-[#cfe9d3]', 'Estudo planejado'],
          ['bg-[#e5dcc6]', 'Descanso'],
          ['bg-ruby', 'Prova'],
        ].map(([c, l]) => (
          <li key={l} className="flex items-center gap-1">
            <span className={cn('h-3 w-3 border-2 border-outline', c)} /> {l}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** T40 — Planejador Inteligente (sugestão determinística da v0.3; plano adaptativo persistido na v0.4). */
export function PlannerPage() {
  useDocumentTitle('Planejador de Estudos');
  const profile = useProfile();
  const dashboard = useDashboard();
  const syl = useSyllabus();
  const tz = profile.data?.timezone ?? 'America/Sao_Paulo';
  const today = civilToday(tz);
  const minutes = profile.data?.availability?.minutesByWeekday ?? null;
  const weekly = minutes?.reduce((a, b) => a + b, 0) ?? 0;
  const contest = dashboard.data?.primaryContest ?? null;
  const [params, setParams] = useSearchParams();
  const useInc = params.get('incidencia') === '1';
  const inc = useIncidence('', 0);
  const incReady = useInc && inc.data?.source === 'provas';
  // Critério da proposta: "Aplicar ao Plano" do Mapa de Incidência abre já com a incidência.
  const [mode, setMode] = useState<PlanModeId>(useInc ? 'incidencia' : 'adaptativo');
  const plans = usePlans(mode);
  const subjects = useMemo(
    () =>
      (syl.data?.subjects ?? []).map((s) => ({ id: s.id, topics: s.topics.length, questions: s.questions })),
    [syl.data],
  );
  const planned = useMemo(() => plannedFrom(plans.data, weekly), [plans.data, weekly]);
  const dayNumber = Math.floor(today.date.getTime() / 86400_000);
  const wd = today.date.getUTCDay();
  const agenda = useMemo(
    () => agendaFor(planned, minutes?.[wd] ?? 0, dayNumber),
    [planned, minutes, wd, dayNumber],
  );
  const studyDays = minutes?.filter((m) => m > 0).length ?? 0;
  const loading = profile.isLoading || dashboard.isLoading || syl.isLoading || plans.isLoading;
  const err = profile.error ?? dashboard.error ?? syl.error ?? plans.error;
  const topSubject = [...planned].sort((a, b) => b.share - a.share)[0];
  const missions = useMissions();
  const lc = dashboard.data?.performance.lessonsCompleted ?? null;
  const planProgress = lc && lc.total ? lc.done / lc.total : 0;
  const l7 = dashboard.data?.performance.last7Days ?? null;
  const last7 = l7 ? l7.reduce((a, x) => a + x.minutes, 0) : null;

  const replanPrompt = `Sou candidato a ${contest ? `${contest.positionName} (${contest.agency}${contest.boardName ? `, banca ${contest.boardName}` : ''})` : 'concurso público'}. Tenho ${fmtMinutes(weekly)} por semana em ${studyDays} dias. ${
    contest?.daysUntilExam != null && contest.daysUntilExam >= 0
      ? `A prova é em ${contest.daysUntilExam} dias.`
      : 'Ainda não há data de prova (estudo pelo edital anterior).'
  } Distribuição atual: ${planned.map((p) => `${p.name} ${fmtMinutes(p.weeklyMinutes)}`).join('; ')}. Sugira ajustes de prioridade, ordem de estudo e técnicas de revisão, sem ultrapassar minha disponibilidade.`;

  return (
    <>
      <header className="frame frame-gold-night mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
            <PixelIcon name="calendar" size={36} />
          </span>
          <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
            Planejador Inteligente de Estudos
          </h1>
        </div>
        {contest ? (
          <p className="flex items-center gap-2 border-2 border-gold-dark bg-night px-3 py-1.5 font-display">
            <span className="text-muted">Concurso ativo:</span>
            <PixelIcon name="temple" size={20} />
            <span className="font-bold text-parchment">
              {contest.agency} — {contest.positionName}
            </span>
          </p>
        ) : null}
      </header>
      {plans.data && planned.length && weekly ? (
        <PlanVersions mode={mode} setMode={setMode} data={plans.data} />
      ) : null}
      {useInc ? (
        <div className="frame frame-violet mb-4 flex flex-wrap items-center gap-3 text-parchment">
          <PixelIcon name="chart" size={28} />
          <p className="flex-1 text-sm">
            {incReady
              ? `Prioridade ajustada pela incidência histórica de ${inc.data!.summary.exams} prova(s) analisada(s) — disciplinas mais cobradas ganham mais tempo, sem ultrapassar sua disponibilidade.`
              : 'Não há provas anteriores analisadas: o plano usa apenas o edital.'}
          </p>
          <button
            type="button"
            className="underline"
            onClick={() => {
              setParams({});
              setMode('edital');
            }}
          >
            Usar só o edital
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[240px]" />
          ))}
        </div>
      ) : err ? (
        <PixelPanel>
          <ErrorState message={errorMessage(err)} />
        </PixelPanel>
      ) : !planned.length || !weekly ? (
        <PixelPanel>
          <EmptyState
            icon="calendar"
            title={!planned.length ? 'Falta o programa do edital' : 'Falta a sua disponibilidade'}
            description={
              !planned.length
                ? 'O plano é montado a partir das disciplinas do edital aprovado no Arquivo Real (vigente ou anterior).'
                : 'Informe quanto tempo você tem para estudar em cada dia da semana.'
            }
            action={
              !planned.length ? (
                <PixelLinkButton to="/app/editais" icon="scroll">
                  Importar edital
                </PixelLinkButton>
              ) : (
                <PixelLinkButton to="/app/configuracoes" icon="hourglass">
                  Informar disponibilidade
                </PixelLinkButton>
              )
            }
          />
        </PixelPanel>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <ParchmentCard title="Plano de Estudos" icon="books" ribbon="ruby">
              <ul className="grid grid-cols-3 gap-1.5 text-center">
                {[
                  {
                    icon: 'calendar' as IconName,
                    label: 'Tempo até a prova',
                    value:
                      contest?.daysUntilExam != null && contest.daysUntilExam >= 0
                        ? `${contest.daysUntilExam} dias`
                        : syl.data?.isCurrent === false
                          ? 'Em aberto'
                          : 'A definir',
                  },
                  { icon: 'hourglass' as IconName, label: 'Carga semanal', value: fmtMinutes(weekly) },
                  {
                    icon: 'target' as IconName,
                    label: 'Meta diária',
                    value: fmtMinutes(Math.round(weekly / Math.max(1, studyDays))),
                  },
                ].map((k) => (
                  <li
                    key={k.label}
                    className="flex flex-col items-center gap-0.5 border-2 border-parchment-3 bg-[#fbf3de] p-1.5"
                  >
                    <span className="text-[0.7rem] leading-tight font-semibold text-ink-soft">{k.label}</span>
                    <span className="flex items-center gap-1 font-display text-lg font-bold">
                      <PixelIcon name={k.icon} size={20} /> {k.value}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-end gap-3">
                <HeroSprite avatar={dashboard.data?.hero.avatar} scale={2} />
                <div className="flex-1">
                  <p className="flex justify-between font-display font-bold">
                    Progresso geral do plano <span>{Math.round(planProgress * 100)}%</span>
                  </p>
                  <div className="pixel-bar mt-1" aria-hidden="true">
                    <span className="bg-emerald" style={{ width: `${planProgress * 100}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-ink-soft">
                    Aulas concluídas na Academia ÷ aulas planejadas.
                  </p>
                </div>
              </div>
            </ParchmentCard>

            <ParchmentCard title="Recomendações do Oráculo (IA)" icon="star" ribbon="violet">
              <div className="flex gap-3">
                <OracleSprite scale={3} />
                <ul className="flex flex-1 flex-col gap-1.5 text-sm">
                  {topSubject ? (
                    <li className="flex items-start gap-1.5">
                      <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" /> Maior fatia do plano:{' '}
                      <strong>{topSubject.name}</strong>
                      {(() => {
                        const n = subjects.find((x) => x.id === topSubject.id)?.questions;
                        return n != null ? ` (${n} questões)` : '';
                      })()}
                      .
                    </li>
                  ) : null}
                  <li className="flex items-start gap-1.5">
                    <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" /> {studyDays} dias de
                    estudo e {7 - studyDays} de descanso por semana — descanso não é penalizado.
                  </li>
                  {syl.data?.isCurrent === false ? (
                    <li className="flex items-start gap-1.5">
                      <PixelIcon name="info" size={16} className="mt-0.5 shrink-0" /> Edital anterior: foque
                      na base; quando o novo sair, importe-o como vigente.
                    </li>
                  ) : null}
                </ul>
              </div>
              <PixelLinkButton to={oracleLink(replanPrompt)} variant="ai" icon="wizard" full className="mt-3">
                Pedir recomendações ao Oráculo
              </PixelLinkButton>
            </ParchmentCard>

            <ParchmentCard title="Calendário de Estudos" icon="calendar" ribbon="ruby">
              <Calendar
                minutesByWeekday={minutes!}
                todayIso={today.iso}
                examDate={contest?.examDate ?? null}
              />
            </ParchmentCard>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.3fr)_minmax(0,0.9fr)]">
            <ParchmentCard title="Disciplinas do Plano" icon="books" ribbon="ruby">
              <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-2 gap-y-1.5 text-sm">
                <span className="font-display text-xs font-bold text-ink-soft">Disciplina</span>
                <span className="font-display text-xs font-bold text-ink-soft">Semana</span>
                <span className="font-display text-xs font-bold text-ink-soft">Prioridade</span>
                {planned.map((p) => (
                  <div key={p.id} className="contents">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold" title={p.reasons.join(' · ')}>
                        {p.name}
                      </span>
                      <span className="pixel-bar h-2" aria-hidden="true">
                        <span className="bg-emerald" style={{ width: `${Math.round(p.share * 100)}%` }} />
                      </span>
                    </span>
                    <span className="self-center font-display font-bold">{fmtMinutes(p.weeklyMinutes)}</span>
                    <span className="self-center">
                      <StatusBadge tone={PRIORITY_TONE[p.priority]}>{p.priority}</StatusBadge>
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                {plans.data?.active
                  ? `Plano aprovado (versão ${plans.data.active.version}), aplicado à sua disponibilidade atual.`
                  : 'Proposta ainda não aprovada.'}{' '}
                Passe o mouse numa disciplina para ver o motivo do tempo.
              </p>
            </ParchmentCard>

            <ParchmentCard
              title={`Agenda de Hoje — ${WEEKDAYS[wd]}`}
              icon="calendar"
              ribbon="ruby"
              action={<StatusBadge tone="info">{fmtMinutes(minutes?.[wd] ?? 0)}</StatusBadge>}
            >
              {agenda.length === 0 ? (
                <EmptyState
                  tone="parchment"
                  icon="heart"
                  title="Hoje é dia de descanso"
                  description="Descanso faz parte da preparação. Volte amanhã!"
                />
              ) : (
                <ol className="flex flex-col gap-2">
                  {agenda.map((b, i) => (
                    <li key={i} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-2">
                      <span className="text-right font-display text-sm font-bold">Bloco {i + 1}</span>
                      <div className={cn('flex items-center gap-2 border-2 px-2 py-1.5', KIND[b.kind].bg)}>
                        <PixelIcon name={KIND[b.kind].icon} size={22} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-display font-bold">{b.subjectName}</span>
                          <span className="block text-xs">
                            {b.kind} · {b.minutes} min
                          </span>
                        </span>
                        <Link
                          to={oracleLink(
                            `${KIND[b.kind].verb} ${b.subjectName}. Tenho ${b.minutes} minutos.`,
                            b.subjectId,
                          )}
                          className="border-2 border-outline bg-gold px-2 py-0.5 font-display text-xs font-bold text-ink hover:brightness-110"
                        >
                          Começar
                        </Link>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </ParchmentCard>

            <div className="flex flex-col gap-4">
              <ParchmentCard title="Missões Diárias" icon="swords" ribbon="ruby">
                {missions.data ? (
                  <MissionList missions={missions.data.daily} compact />
                ) : (
                  <Skeleton className="h-40" />
                )}
              </ParchmentCard>
              <ParchmentCard title="Metas da Semana" icon="trophy" ribbon="ruby">
                <ul className="flex flex-col gap-1 text-sm">
                  <li className="flex justify-between">
                    <span>Horas planejadas</span> <strong>{fmtMinutes(weekly)}</strong>
                  </li>
                  <li className="flex justify-between">
                    <span>Horas registradas (7 dias)</span>{' '}
                    <strong>{last7 === null ? '—' : fmtMinutes(last7)}</strong>
                  </li>
                  <li className="flex justify-between">
                    <span>Tópicos no edital</span>{' '}
                    <strong>{subjects.reduce((a, s) => a + s.topics, 0)}</strong>
                  </li>
                </ul>
                <p className="mt-1 text-xs text-ink-soft">
                  Horas estimadas pelas etapas de aula e avaliações registradas.
                </p>
              </ParchmentCard>
            </div>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <PixelLinkButton to="/app/configuracoes" variant="ghost" icon="gear" size="lg">
              Ajustes do Plano
            </PixelLinkButton>
            <PixelLinkButton to={oracleLink(replanPrompt)} variant="ai" icon="wizard" size="lg">
              Conversar com o Oráculo
            </PixelLinkButton>
            <PixelLinkButton to="/app/heroi/habilidades" variant="secondary" icon="tree" size="lg">
              Árvore de Habilidades
            </PixelLinkButton>
            {agenda[0] ? (
              <PixelLinkButton
                to={oracleLink(
                  `${KIND[agenda[0].kind].verb} ${agenda[0].subjectName}. Tenho ${agenda[0].minutes} minutos.`,
                  agenda[0].subjectId,
                )}
                icon="arrowright"
                size="lg"
              >
                Iniciar Estudo Agora
              </PixelLinkButton>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-muted">
            O plano aprovado vale para Meu Dia e para a agenda; se a sua disponibilidade mudar, as fatias
            aprovadas são reaplicadas sem ultrapassá-la. Use “Replanejar” para gerar uma nova versão.
          </p>
        </>
      )}
    </>
  );
}
