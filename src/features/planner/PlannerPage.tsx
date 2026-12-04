import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PlansDto } from '@shared/api';
import { api } from '@/lib/api';
import { keys } from '@/lib/session';
import { useAcademia } from '@/lib/academia';
import { useToast } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import {
  ActionBar,
  ActiveContestCard,
  KitBar,
  KitKpi,
  KitPanel,
  RealmBanner,
  RealmTabs,
} from '@/components/ui/Realm';
import { BREAK, hhmm } from '@/features/today/schedule';
import { useIncidence } from '@/features/bancas/provas';
import { WEEKDAYS } from '@shared/schemas/profile';
import { errorMessage } from '@/lib/api';
import { useDashboard, useProfile } from '@/lib/session';
import { useMissions } from '@/lib/academia';
import { MissionList } from '@/features/gamification/MissionList';
import { oracleLink, useSyllabus } from '@/lib/syllabus';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { subjectIcon } from '@/features/academia/kit';
import { agendaFor, fmtMinutes, type AgendaBlock } from '@shared/domain/plan';
import type { PlanModeId } from '@shared/api';
import { MODE_LABEL, PlanVersions, plannedFrom, usePlans } from './PlanVersions';
import { useScene } from '@/lib/themeAssets';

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
const PRIORITY_CLS = {
  Alta: 'bg-ruby text-parchment',
  Média: 'bg-gold text-ink',
  Baixa: 'bg-emerald text-ink',
} as const;
const KIND_BG: Record<AgendaBlock['kind'], string> = {
  Teoria: 'bg-[#dbe8f7]',
  Exercícios: 'bg-[#f8dcdc]',
  Revisão: 'bg-[#e9e0fb]',
};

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

/** Nível de incidência em 5 barrinhas (proporção relativa à maior disciplina). */
function IncBars({ share, max }: { share: number | null; max: number }) {
  const n = share === null || max <= 0 ? 0 : Math.max(1, Math.round((share / max) * 5));
  return (
    <span
      className="flex items-end gap-0.5"
      role="img"
      aria-label={share === null ? 'Sem dados' : `${Math.round(share * 100)}% das questões`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={cn('w-1.5 border border-outline', i <= n ? 'bg-violet-dark' : 'bg-parchment-2')}
          style={{ height: 4 + i * 2 }}
        />
      ))}
    </span>
  );
}

/** T40 — Planejador Inteligente (protótipo v0.6): plano aprovado e versionado, com dados reais. */
export function PlannerPage() {
  const studyBg = useScene('study');
  useDocumentTitle('Planejador de Estudos');
  const profile = useProfile();
  const dashboard = useDashboard();
  const syl = useSyllabus();
  const academia = useAcademia();
  const qc = useQueryClient();
  const toast = useToast();
  const tz = profile.data?.timezone ?? 'America/Sao_Paulo';
  const today = civilToday(tz);
  const minutes = profile.data?.availability?.minutesByWeekday ?? null;
  const weekly = minutes?.reduce((a, b) => a + b, 0) ?? 0;
  const contest = dashboard.data?.primaryContest ?? null;
  const [params, setParams] = useSearchParams();
  const useInc = params.get('incidencia') === '1';
  const inc = useIncidence('', 0);
  const incReady = useInc && inc.data?.source === 'provas';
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
  // Parcela de revisão na semana (blocos "Revisão" ÷ minutos planejados), calculada pela própria agenda.
  const reviewShare = useMemo(() => {
    if (!minutes || !weekly) return null;
    let rev = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.date.getTime() + i * 86400_000);
      for (const b of agendaFor(planned, minutes[d.getUTCDay()] ?? 0, dayNumber + i))
        if (b.kind === 'Revisão') rev += b.minutes;
    }
    return rev / weekly;
  }, [planned, minutes, weekly, today.date, dayNumber]);
  const studyDays = minutes?.filter((m) => m > 0).length ?? 0;
  const loading = profile.isLoading || dashboard.isLoading || syl.isLoading || plans.isLoading;
  const err = profile.error ?? dashboard.error ?? syl.error ?? plans.error;
  const topSubject = [...planned].sort((a, b) => b.share - a.share)[0];
  const missions = useMissions();
  const perf = dashboard.data?.performance;
  const l7 = perf?.last7Days ?? null;
  const last7 = l7 ? l7.reduce((a, x) => a + x.minutes, 0) : null;
  const adherence = last7 !== null && weekly ? Math.min(1, last7 / weekly) : null;
  const acc = new Map((academia.data?.subjects ?? []).map((s) => [s.id, s.accuracy]));
  const incShare = new Map(
    (inc.data?.bySubject ?? []).filter((x) => x.subjectId).map((x) => [x.subjectId!, x.share]),
  );
  const maxInc = Math.max(0, ...incShare.values());
  const start =
    Number((profile.data?.preferences.studyStart ?? '08:00').slice(0, 2)) * 60 +
    Number((profile.data?.preferences.studyStart ?? '08:00').slice(3, 5));
  const topicsTotal = subjects.reduce((a, s) => a + s.topics, 0);
  const approve = useMutation({
    mutationFn: () => api<PlansDto>('/api/plans/approve', { body: { mode } }),
    onSuccess: (r) => {
      qc.setQueryData(['plans', mode], r);
      void qc.invalidateQueries({ queryKey: ['plans'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.push('success', `Plano versão ${r.active?.version ?? ''} aprovado.`);
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const replanPrompt = `Sou candidato a ${contest ? `${contest.positionName} (${contest.agency}${contest.boardName ? `, banca ${contest.boardName}` : ''})` : 'concurso público'}. Tenho ${fmtMinutes(weekly)} por semana em ${studyDays} dias. ${
    contest?.daysUntilExam != null && contest.daysUntilExam >= 0
      ? `A prova é em ${contest.daysUntilExam} dias.`
      : 'Ainda não há data de prova (estudo pelo edital anterior).'
  } Distribuição atual: ${planned.map((p) => `${p.name} ${fmtMinutes(p.weeklyMinutes)}`).join('; ')}. Sugira ajustes de prioridade, ordem de estudo e técnicas de revisão, sem ultrapassar minha disponibilidade.`;
  const startPrompt = agenda[0]
    ? oracleLink(
        `${KIND[agenda[0].kind].verb} ${agenda[0].subjectName}. Tenho ${agenda[0].minutes} minutos.`,
        agenda[0].subjectId,
      )
    : '/app/hoje';

  return (
    <>
      <RealmBanner
        icon="calendar"
        title="Planejador Inteligente de Estudos"
        subtitle="Um plano sugerido, personalizado e adaptativo: edital, incidência histórica, sua disponibilidade e seu desempenho viram um plano acionável. Analise, ajuste se precisar e aprove."
        right={<ActiveContestCard />}
      />
      {useInc ? (
        <div className="frame frame-violet mb-3 flex flex-wrap items-center gap-3 text-parchment">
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
        <div className="grid gap-3 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[220px]" />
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
          <section
            className="frame frame-gold-night mb-3 grid gap-3 p-2 text-parchment xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1.6fr)]"
            aria-label="Seu plano de estudos"
          >
            <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-2">
              <div
                className="relative min-h-36 overflow-hidden border-2 border-outline bg-cover"
                style={{
                  backgroundImage: `url(${studyBg.url})`,
                  backgroundPosition: studyBg.pixel ? '30% 70%' : '40% 60%',
                  imageRendering: studyBg.rendering,
                }}
                aria-hidden="true"
              >
                <OracleSprite scale={3} className="absolute bottom-1 left-1/2 -translate-x-1/2" />
              </div>
              <div className="border-[3px] border-gold-dark bg-parchment p-2 text-ink">
                <h2 className="flex items-center gap-2 font-display text-xl font-bold">
                  <PixelIcon name="crown" size={26} /> Seu Plano de Estudos
                </h2>
                <p className="mt-1 text-sm">
                  {plans.data?.active
                    ? `Plano aprovado (versão ${plans.data.active.version}, critério ${MODE_LABEL[plans.data.active.mode].label}), aplicado à sua disponibilidade atual.`
                    : 'Proposta ainda não aprovada: analise os detalhes, ajuste se quiser e aprove para gerar seu ciclo de estudos.'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6">
              <KitKpi icon="hourglass" label="Horas/semana" value={fmtMinutes(weekly)} />
              <KitKpi
                icon="calendar"
                label="Data da prova"
                value={
                  contest?.examDate
                    ? new Date(`${contest.examDate}T12:00:00Z`).toLocaleDateString('pt-BR', {
                        timeZone: 'UTC',
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                      })
                    : 'A definir'
                }
              />
              <KitKpi
                icon="openbook"
                label="Cobertura do edital"
                tone="green"
                value={perf?.syllabusCoverage == null ? '—' : `${Math.round(perf.syllabusCoverage * 100)}%`}
                title="Tópicos do edital cobertos por aulas concluídas"
              />
              <KitKpi
                icon="target"
                label="Aderência ao plano"
                tone="green"
                value={adherence === null ? '—' : `${Math.round(adherence * 100)}%`}
                title="Tempo estimado dos últimos 7 dias ÷ horas planejadas por semana"
              />
              <KitKpi
                icon="hourglass"
                label="Tempo por dia"
                value={fmtMinutes(Math.round(weekly / Math.max(1, studyDays)))}
                title={`Média dos ${studyDays} dias de estudo`}
              />
              <KitKpi
                icon="cycle"
                label="Revisão reservada"
                tone="green"
                value={reviewShare === null ? '—' : `${Math.round(reviewShare * 100)}%`}
                title="Minutos em blocos de revisão na agenda dos próximos 7 dias"
              />
            </div>
          </section>

          <RealmTabs<PlanModeId | 'cal'>
            label="Critério do plano"
            value={mode}
            onChange={(v) => {
              if (v === 'cal') document.getElementById('calendario')?.scrollIntoView({ behavior: 'smooth' });
              else setMode(v);
            }}
            items={[
              { id: 'edital', label: 'Edital', icon: 'scroll' },
              { id: 'incidencia', label: 'Incidência', icon: 'chart' },
              { id: 'adaptativo', label: 'Adaptativo', icon: 'bulb' },
              { id: 'cal', label: 'Calendário', icon: 'calendar' },
            ]}
          />

          <div className="grid gap-3 xl:grid-cols-[minmax(0,2.1fr)_minmax(0,0.95fr)_minmax(0,0.9fr)]">
            <div className="flex min-w-0 flex-col gap-3">
              <KitPanel
                icon="books"
                title={`Disciplinas do Plano (${planned.length})`}
                extra={<span className="text-xs">{MODE_LABEL[mode].label}</span>}
              >
                <div
                  className="overflow-x-auto"
                  tabIndex={0}
                  role="region"
                  aria-label="Tabela de disciplinas do plano"
                >
                  <table className="w-full min-w-[680px] text-sm">
                    <thead>
                      <tr className="border-b-2 border-paper-line text-left font-display text-xs">
                        <th className="py-1 pr-1">#</th>
                        <th>Disciplina</th>
                        <th>Prioridade</th>
                        <th>Min/semana</th>
                        <th className="w-32">Domínio atual</th>
                        <th>Incidência</th>
                        <th>Justificativa (resumo)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {planned.map((p, i) => (
                        <tr key={p.id} className="border-b border-paper-line/70 align-middle">
                          <td className="py-1.5 pr-1 font-display font-bold">{i + 1}</td>
                          <td className="pr-2">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <PixelIcon name={subjectIcon(p.name)} size={20} />
                              {p.name}
                            </span>
                          </td>
                          <td className="pr-2">
                            <span
                              className={cn(
                                'inline-block min-w-16 border-2 border-outline px-1 text-center text-xs font-bold',
                                PRIORITY_CLS[p.priority],
                              )}
                            >
                              {p.priority}
                            </span>
                          </td>
                          <td className="pr-2 font-display font-bold whitespace-nowrap">
                            {p.weeklyMinutes} min
                          </td>
                          <td className="pr-2">
                            <KitBar value={acc.get(p.id) ?? null} label={`Acerto em ${p.name}`} />
                          </td>
                          <td className="pr-2">
                            <IncBars share={incShare.get(p.id) ?? null} max={maxInc} />
                          </td>
                          <td className="min-w-[170px] text-xs leading-tight">
                            {p.reasons.slice(0, 2).join(' · ') || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-1 text-[11px] text-ink-soft">
                  Domínio = acerto nas suas questões da disciplina. Incidência ={' '}
                  {inc.data?.source === 'provas'
                    ? 'provas anteriores analisadas'
                    : 'distribuição de questões no edital'}
                  .
                </p>
              </KitPanel>
              <div className="grid gap-3 lg:grid-cols-2">
                <KitPanel icon="chart" title="Distribuição por Disciplina (carga semanal)">
                  <ul className="flex flex-col gap-1 text-xs">
                    {[...planned]
                      .sort((a, b) => b.share - a.share)
                      .map((p, i) => (
                        <li
                          key={p.id}
                          className="grid grid-cols-[minmax(0,1fr)_minmax(60px,1.2fr)_auto] items-center gap-2"
                        >
                          <span className="truncate font-semibold">{p.name}</span>
                          <span className="h-3 border border-outline bg-parchment-2">
                            <span
                              className="block h-full"
                              style={{
                                width: `${Math.round(p.share * 100)}%`,
                                background: ['#6b4fb0', '#3f6fa8', '#2f7d55', '#a48cd9', '#75a9df'][i % 5],
                              }}
                            />
                          </span>
                          <span className="whitespace-nowrap font-bold">
                            {Math.round(p.share * 100)}% ({p.weeklyMinutes} min)
                          </span>
                        </li>
                      ))}
                  </ul>
                </KitPanel>
                <KitPanel icon="quill" title="Observações e Restrições do Plano">
                  <ul className="flex flex-col gap-1.5 text-xs">
                    <li className="flex gap-1.5">
                      <PixelIcon name="hourglass" size={16} /> Disponibilidade: {fmtMinutes(weekly)}/semana em{' '}
                      {studyDays} dias ({7 - studyDays} de descanso, sem penalidade).
                    </li>
                    <li className="flex gap-1.5">
                      <PixelIcon name="target" size={16} /> O plano nunca ultrapassa a sua disponibilidade.
                    </li>
                    <li className="flex gap-1.5">
                      <PixelIcon name="cycle" size={16} /> Blocos de até 50 min alternam teoria, exercícios e
                      revisão.
                    </li>
                    <li className="flex gap-1.5">
                      <PixelIcon name="sun" size={16} /> Início dos estudos:{' '}
                      {profile.data?.preferences.studyStart ?? '08:00'} (altere em Meu Dia).
                    </li>
                    {plans.data?.stale ? (
                      <li className="flex gap-1.5 font-bold text-ruby-dark">
                        <PixelIcon name="warning" size={16} />{' '}
                        {plans.data.stale.availabilityChanged
                          ? 'Sua disponibilidade mudou'
                          : 'O programa do edital mudou'}{' '}
                        desde a aprovação: vale replanejar.
                      </li>
                    ) : null}
                    {syl.data?.isCurrent === false ? (
                      <li className="flex gap-1.5">
                        <PixelIcon name="info" size={16} /> Edital anterior: quando o novo sair, importe-o
                        como vigente.
                      </li>
                    ) : null}
                  </ul>
                </KitPanel>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              <KitPanel icon="star" title="Recomendações do Oráculo (IA)">
                <div className="flex gap-3">
                  <OracleSprite scale={3} className="shrink-0" />
                  <ul className="flex flex-1 flex-col gap-1.5 text-sm">
                    {topSubject ? (
                      <li className="flex items-start gap-1.5">
                        <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" />
                        <span>
                          Priorize <strong>{topSubject.name}</strong>: maior fatia do plano (
                          {Math.round(topSubject.share * 100)}%).
                        </span>
                      </li>
                    ) : null}
                    {(academia.data?.subjects ?? [])
                      .filter((x) => x.accuracy !== null && x.answered >= 5)
                      .sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1))
                      .slice(0, 1)
                      .map((w) => (
                        <li key={w.id} className="flex items-start gap-1.5">
                          <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" />
                          <span>
                            Reforce <strong>{w.name}</strong>: seu menor acerto (
                            {Math.round((w.accuracy ?? 0) * 100)}%).
                          </span>
                        </li>
                      ))}
                    {reviewShare !== null ? (
                      <li className="flex items-start gap-1.5">
                        <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" />
                        <span>{Math.round(reviewShare * 100)}% do tempo da semana já é revisão.</span>
                      </li>
                    ) : null}
                  </ul>
                </div>
                <PixelLinkButton to={oracleLink(replanPrompt)} variant="ai" icon="star" full className="mt-2">
                  Pedir novas recomendações
                </PixelLinkButton>
              </KitPanel>
              <KitPanel
                icon="calendar"
                title="Agenda de Hoje"
                extra={
                  <span className="border-2 border-outline bg-night px-1.5 text-xs font-bold text-parchment">
                    {fmtMinutes(minutes?.[wd] ?? 0)}
                  </span>
                }
              >
                <p className="mb-1 text-sm font-semibold">
                  {WEEKDAYS[wd]},{' '}
                  {today.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', timeZone: 'UTC' })}
                </p>
                {agenda.length === 0 ? (
                  <EmptyState
                    tone="parchment"
                    icon="heart"
                    title="Hoje é dia de descanso"
                    description="Descanso faz parte da preparação."
                  />
                ) : (
                  <ol className="flex flex-col gap-2">
                    {(() => {
                      let t = start;
                      return agenda.map((b, i) => {
                        const at = t;
                        t += b.minutes + BREAK;
                        return (
                          <li key={i} className="grid grid-cols-[46px_minmax(0,1fr)] items-center gap-2">
                            <span className="font-display text-sm font-bold">{hhmm(at)}</span>
                            <Link
                              to={oracleLink(
                                `${KIND[b.kind].verb} ${b.subjectName}. Tenho ${b.minutes} minutos.`,
                                b.subjectId,
                              )}
                              className={cn(
                                'flex items-center gap-2 border-2 border-outline px-2 py-1.5 hover:brightness-105',
                                KIND_BG[b.kind],
                              )}
                            >
                              <PixelIcon name={KIND[b.kind].icon} size={22} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-display font-bold">{b.subjectName}</span>
                                <span className="block text-xs">{b.kind}</span>
                              </span>
                              <span className="border-2 border-outline bg-gold px-1 text-xs font-bold">
                                {b.minutes} min
                              </span>
                            </Link>
                          </li>
                        );
                      });
                    })()}
                  </ol>
                )}
              </KitPanel>
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              <div id="calendario">
                <KitPanel icon="calendar" title="Calendário / Ciclo de Estudos">
                  <Calendar
                    minutesByWeekday={minutes!}
                    todayIso={today.iso}
                    examDate={contest?.examDate ?? null}
                  />
                </KitPanel>
              </div>
              <KitPanel icon="swords" title="Missões Diárias">
                {missions.data ? (
                  <MissionList missions={missions.data.daily} compact />
                ) : (
                  <Skeleton className="h-32" />
                )}
              </KitPanel>
              <KitPanel icon="trophy" title="Metas da Semana">
                <ul className="flex flex-col gap-1 text-sm">
                  <li className="flex justify-between">
                    <span>Horas planejadas</span>
                    <strong>{fmtMinutes(weekly)}</strong>
                  </li>
                  <li className="flex justify-between">
                    <span>Horas estudadas (7 dias)</span>
                    <strong>{last7 === null ? '—' : fmtMinutes(last7)}</strong>
                  </li>
                  <li className="flex justify-between">
                    <span>Tópicos do edital</span>
                    <strong>{topicsTotal}</strong>
                  </li>
                  <li className="flex justify-between">
                    <span>Aderência semanal (meta ≥ 90%)</span>
                    <strong>{adherence === null ? '—' : `${Math.round(adherence * 100)}%`}</strong>
                  </li>
                </ul>
                <div className="mt-1">
                  <KitBar value={adherence} label="Aderência semanal" />
                </div>
              </KitPanel>
            </div>
          </div>

          <ActionBar>
            <PixelLinkButton to="/app/configuracoes" variant="ghost" icon="gear" size="lg">
              Ajustar Restrições
            </PixelLinkButton>
            <PixelLinkButton to={oracleLink(replanPrompt)} variant="ai" icon="wizard" size="lg">
              Conversar com o Oráculo
            </PixelLinkButton>
            <PixelLinkButton to="/app/hoje" variant="secondary" icon="eye" size="lg">
              Prévia do Ciclo
            </PixelLinkButton>
            <PixelButton
              variant="primary"
              icon="check"
              size="lg"
              loading={approve.isPending}
              onClick={() => approve.mutate()}
            >
              {plans.data?.active && plans.data.active.mode === mode
                ? 'Aprovar nova versão'
                : 'Aprovar este plano'}
            </PixelButton>
            <PixelLinkButton to={startPrompt} variant="gold" icon="swords" size="lg">
              Iniciar estudo agora
            </PixelLinkButton>
          </ActionBar>

          <div className="mt-3">
            {plans.data ? <PlanVersions mode={mode} setMode={setMode} data={plans.data} /> : null}
          </div>
          <p className="mt-2 text-xs text-muted">
            Aprovar cria uma nova versão e arquiva a anterior (histórico acima). Se a sua disponibilidade
            mudar, as fatias aprovadas são reaplicadas sem ultrapassá-la.
          </p>
        </>
      )}
    </>
  );
}
