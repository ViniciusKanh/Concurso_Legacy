/**
 * T05 — Central da Jornada (protótipo "base de comando"): Concurso Ativo com a cena do herói, quatro
 * indicadores, Sequência de Estudos, Meu Dia, Missões de Hoje, Próximo Marco da Jornada, Atlas, Arquivo Real,
 * Calendário do Concurso, Desempenho, Evolução Semanal, Atividades Recentes e barra de atalhos.
 * Tudo com dados reais; ausência de dados aparece como tal (nunca como zero inventado).
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { DashboardDto, EditalSummaryDto, JourneyDto } from '@shared/api';
import { useDashboard, useProfile } from '@/lib/session';
import { useMissions, useToday } from '@/lib/academia';
import { useContestCalendar } from '@/lib/calendar';
import { api, errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelPanel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelLinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';
import { Input } from '@/components/ui/Form';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import {
  BoardTitle,
  BarLineChart,
  CHART,
  DateChip,
  HBar,
  NoData,
  Panel,
  fmtMin,
  fmtPct,
  relTime,
  weekdayShort,
} from '@/components/ui/Board';
import { MissionList } from '@/features/gamification/MissionList';
import { schedule } from '@/features/today/schedule';
import { subjectIcon } from '@/features/academia/kit';
import { editalKeys, fmtBytes } from '@/features/editais/upload';
import { useScene } from '@/lib/themeAssets';

type D = DashboardDto;
const pctOf = (a: number, b: number) => (b ? a / b : null);

function ActiveContest({ d, journey }: { d: D; journey: JourneyDto | undefined }) {
  const c = d.primaryContest;
  const prog = journey?.progress;
  const p = prog && prog.total ? prog.done / prog.total : 0;
  const bg = useScene('login');
  return (
    <section
      aria-labelledby="concurso-ativo"
      className="frame frame-gold-night grid overflow-hidden p-0 text-parchment sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:col-span-6"
    >
      <div className="relative min-h-44 border-b-2 border-outline sm:border-r-2 sm:border-b-0">
        <div
          className="absolute inset-0 bg-cover"
          style={{
            backgroundImage: `url(${bg.url})`,
            backgroundPosition: bg.pixel ? '62% 75%' : '50% 60%',
            imageRendering: bg.rendering,
          }}
          aria-hidden="true"
        />
        <div
          className="absolute bottom-[6%] left-[10%] drop-shadow-[3px_3px_0_rgb(0_0_0_/_0.45)]"
          aria-hidden="true"
        >
          <HeroSprite avatar={d.hero.avatar} scale={3} />
        </div>
      </div>
      <div className="flex flex-col gap-1 p-3">
        <p className="flex items-center gap-1.5 font-display text-sm font-bold text-gold">
          <PixelIcon name="trophy" size={20} /> Concurso Ativo
        </p>
        {c ? (
          <>
            <h2
              id="concurso-ativo"
              className="font-display text-2xl leading-tight font-bold text-shadow-pixel"
            >
              {c.agency}
            </h2>
            <p className="text-sm">{c.positionName}</p>
            <p className="text-sm text-muted">Banca: {c.boardName ?? 'a definir'}</p>
            <p className="mt-1">
              <span
                className={cn(
                  'inline-block border-2 border-outline px-2 font-display text-sm font-bold',
                  c.edital.subjects > 0 ? 'bg-emerald-dark' : 'bg-gold-dark',
                )}
              >
                {c.edital.subjects > 0
                  ? 'Preparação em andamento'
                  : c.edital.status
                    ? 'Edital em processamento'
                    : 'Aguardando o edital'}
              </span>
            </p>
            <div className="mt-auto pt-2">
              <p className="flex justify-between text-xs text-muted">
                <span>Progresso geral da jornada</span>
                <strong className="text-parchment">{Math.round(p * 100)}%</strong>
              </p>
              <span
                className="pixel-bar mt-0.5 block h-3"
                role="img"
                aria-label={`Progresso da jornada ${Math.round(p * 100)}%`}
              >
                <span className="bg-emerald" style={{ width: `${p * 100}%` }} />
              </span>
            </div>
          </>
        ) : (
          <>
            <h2 id="concurso-ativo" className="font-display text-xl">
              Nenhum concurso definido
            </h2>
            <p className="text-sm text-muted">
              Cadastre o concurso e o cargo-alvo para começar a preparação.
            </p>
            <PixelLinkButton to="/app/concursos/novo" icon="flag" className="mt-auto self-start">
              Cadastrar concurso
            </PixelLinkButton>
          </>
        )}
      </div>
    </section>
  );
}

function KpiQuad({ d }: { d: D }) {
  const lc = d.performance.lessonsCompleted;
  const acc = d.performance.accuracy;
  const min = (d.performance.last7Days ?? []).reduce((s, x) => s + x.minutes, 0);
  const tiles: Array<{ icon: IconName; v: string; l: string; title: string }> = [
    {
      icon: 'openbook',
      v: lc ? fmtPct(pctOf(lc.done, lc.total), 0) : '—',
      l: 'Progresso do Curso',
      title: lc ? `${lc.done} de ${lc.total} aulas concluídas` : 'Nenhuma aula gerada ainda',
    },
    {
      icon: 'books',
      v: fmtPct(d.performance.syllabusCoverage, 0),
      l: 'Cobertura Estudada',
      title: 'Tópicos do edital cobertos por aulas concluídas',
    },
    {
      icon: 'target',
      v: acc && acc.answered ? fmtPct(acc.correct / acc.answered, 0) : '—',
      l: 'Acerto Geral',
      title: acc ? `${acc.correct} de ${acc.answered} questões` : 'Sem questões respondidas',
    },
    {
      icon: 'hourglass',
      v: d.performance.last7Days ? fmtMin(min) : '—',
      l: 'Horas de Estudo (7 dias)',
      title: 'Tempo estimado pelas etapas, avaliações e revisões',
    },
  ];
  return (
    <ul
      className="frame frame-gold-night grid grid-cols-2 gap-2 text-parchment sm:grid-cols-4 xl:col-span-3 xl:grid-cols-2"
      aria-label="Indicadores"
    >
      {tiles.map((t) => (
        <li
          key={t.l}
          title={t.title}
          className="flex flex-col items-center justify-center border-2 border-gold-dark/60 bg-night-deep p-2 text-center"
        >
          <PixelIcon name={t.icon} size={34} />
          <span className="font-display text-2xl leading-tight font-bold">{t.v}</span>
          <span className="text-xs leading-tight text-muted">{t.l}</span>
        </li>
      ))}
    </ul>
  );
}

function StreakCard({ d }: { d: D }) {
  const days = d.performance.last7Days;
  return (
    <section
      aria-labelledby="sequencia"
      className="frame frame-gold-night flex flex-col items-center text-parchment xl:col-span-3"
    >
      <h2 id="sequencia" className="flex items-center gap-2 font-display text-lg font-bold text-gold">
        <PixelIcon name="flame" size={24} /> Sequência de Estudos
      </h2>
      <p className="flex items-center gap-2">
        <PixelIcon name="flame" size={48} />
        <span className="font-display text-4xl font-bold text-gold text-shadow-pixel">
          {d.campaign.streak}
        </span>
        <span className="font-display text-lg leading-tight">
          {d.campaign.streak === 1 ? 'dia' : 'dias'}
          <br />
          consecutivos
        </span>
      </p>
      <ol className="mt-1 grid w-full grid-cols-7 gap-1" aria-label="Últimos 7 dias">
        {(days ?? []).map((x) => (
          <li
            key={x.date}
            className="flex flex-col items-center text-xs font-bold"
            aria-label={`${weekdayShort(x.date)}: ${x.minutes ? 'estudou' : 'sem estudo'}`}
          >
            {weekdayShort(x.date).charAt(0)}
            <span
              className={cn(
                'mt-0.5 flex h-6 w-6 items-center justify-center border-2 border-outline',
                x.minutes ? 'bg-emerald' : 'bg-surface-3',
              )}
            >
              {x.minutes ? <PixelIcon name="check" size={16} /> : null}
            </span>
          </li>
        ))}
      </ol>
      {!days ? <p className="text-xs text-muted">Estude hoje para acender a chama.</p> : null}
    </section>
  );
}

function MyDayMini() {
  const q = useToday();
  const t = q.data;
  const blocks = t ? schedule(t) : [];
  const total = blocks.reduce((s, b) => s + b.minutes, 0);
  return (
    <Panel
      icon="sun"
      title="Meu Dia"
      tone="parchment"
      extra={
        total ? (
          <span className="border-2 border-outline bg-night px-2 text-xs font-bold text-parchment">
            {fmtMin(total)} planejadas
          </span>
        ) : null
      }
    >
      {q.isLoading ? (
        <Skeleton className="h-28" />
      ) : !blocks.length ? (
        <NoData>
          {t?.minutesToday === 0
            ? 'Hoje é dia de descanso.'
            : 'Sem agenda: aprove o edital para montar o plano.'}
        </NoData>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {blocks.slice(0, 4).map((b, i) => (
            <li
              key={i}
              className="flex items-center gap-2 border-b border-parchment-3 pb-1.5 last:border-b-0"
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center border-2 border-outline',
                  b.done ? 'bg-emerald' : 'bg-parchment',
                )}
              >
                {b.done ? <PixelIcon name="check" size={14} /> : null}
              </span>
              <PixelIcon name={subjectIcon(b.subjectName)} size={24} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display font-bold">{b.subjectName}</p>
                <p className="truncate text-xs text-ink-soft">
                  {b.kind}
                  {b.lesson ? `: ${b.lesson.title}` : ''}
                </p>
              </div>
              <span className="shrink-0 border-2 border-outline bg-blue/40 px-1.5 text-xs font-bold">
                {b.minutes} min
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/app/hoje" className="mt-1 block text-right text-sm font-bold underline">
        Abrir Meu Dia →
      </Link>
    </Panel>
  );
}

function NextMilestone({ journey }: { journey: JourneyDto | undefined }) {
  const stop = journey?.stops.find((s) => s.status === 'current') ?? null;
  const done = stop?.missions.filter((m) => m.done).length ?? 0;
  const total = stop?.missions.length ?? 0;
  return (
    <Panel icon="map" title="Próximo Marco da Jornada">
      {stop ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-3">
            <PixelIcon name="scroll" size={40} />
            <div className="flex-1">
              <p className="font-display text-xl leading-tight font-bold">{stop.title}</p>
              <p className="text-sm text-muted">{stop.description}</p>
            </div>
            <PixelIcon name="chest" size={56} />
          </div>
          <p className="flex items-center gap-2 text-sm">
            <strong>
              {done} de {total} etapas
            </strong>
            <span className="pixel-bar block h-3 flex-1" role="img" aria-label={`${done} de ${total}`}>
              <span className="bg-emerald" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
            </span>
          </p>
          <Link to="/app/jornada" className="text-right text-sm font-bold text-gold underline">
            Ver Mapa da Jornada →
          </Link>
        </div>
      ) : (
        <NoData>Carregando a jornada…</NoData>
      )}
    </Panel>
  );
}

function AtlasSearch() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const cal = useContestCalendar();
  const chips = [
    ...new Set(cal.contests.flatMap((c) => [c.agency, c.boardName ?? '']).filter(Boolean)),
  ].slice(0, 5);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    nav(`/app/concursos${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`);
  };
  return (
    <Panel icon="temple" title="Atlas dos Concursos" tone="parchment">
      <p className="mb-1 text-sm text-ink-soft">Pesquise seus concursos, cargos e bancas.</p>
      <form onSubmit={submit} className="flex gap-1">
        <label className="flex-1">
          <span className="sr-only">Buscar concurso, órgão, cargo ou banca</span>
          <Input
            placeholder="Buscar concurso, órgão, cargo ou banca…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button
          type="submit"
          aria-label="Buscar"
          className="flex w-12 items-center justify-center border-2 border-outline bg-violet-dark hover:brightness-110"
        >
          <PixelIcon name="search" size={24} />
        </button>
      </form>
      {chips.length ? (
        <>
          <p className="mt-2 text-xs font-bold">Seus atalhos</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <Link
                key={c}
                to={`/app/concursos?q=${encodeURIComponent(c)}`}
                className="max-w-[180px] truncate border-2 border-outline bg-blue-dark px-2 py-0.5 text-xs font-bold text-parchment hover:brightness-110"
              >
                {c}
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </Panel>
  );
}

const ED_STATUS: Record<
  EditalSummaryDto['status'],
  [string, 'success' | 'info' | 'warning' | 'danger' | 'future' | 'ai']
> = {
  uploading: ['Envio incompleto', 'warning'],
  ready: ['Pronto para leitura', 'info'],
  extracting: ['Lendo…', 'ai'],
  review: ['Conferência', 'warning'],
  approved: ['Aprovado', 'success'],
  failed: ['Falhou', 'danger'],
  canceled: ['Cancelado', 'future'],
};

function ArchiveMini() {
  const q = useQuery({ queryKey: editalKeys.list, queryFn: () => api<EditalSummaryDto[]>('/api/editais') });
  const list = (q.data ?? []).filter((e) => e.status !== 'canceled');
  return (
    <Panel icon="scroll" title="Arquivo Real — Editais" tone="parchment">
      {q.isLoading ? (
        <Skeleton className="h-20" />
      ) : list.length ? (
        <ul className="flex flex-col gap-2">
          {list.slice(0, 2).map((e) => (
            <li key={e.id} className="flex items-center gap-2">
              <PixelIcon name="pdf" size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{e.fileName}</p>
                <p className="truncate text-xs text-ink-soft">
                  {e.contestLabel} · {fmtBytes(e.sizeBytes)} ·{' '}
                  {new Date(e.createdAt).toLocaleDateString('pt-BR')}
                </p>
              </div>
              <StatusBadge tone={ED_STATUS[e.status][1]}>{ED_STATUS[e.status][0]}</StatusBadge>
              {e.status === 'review' || e.status === 'approved' ? (
                <Link
                  to={`/app/editais/${e.id}`}
                  aria-label={`Abrir ${e.fileName}`}
                  className="flex h-8 w-8 items-center justify-center border-2 border-outline hover:bg-gold/40"
                >
                  <PixelIcon name="eye" size={18} />
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <NoData>Nenhum edital ainda.</NoData>
      )}
      <Link to="/app/editais" className="mt-2 block text-center text-sm font-bold text-blue-dark underline">
        {list.length ? `Ver todos os editais (${list.length}) →` : 'Importar edital →'}
      </Link>
    </Panel>
  );
}

function CalendarMini() {
  const cal = useContestCalendar();
  return (
    <Panel icon="calendar" title="Calendário do Concurso" tone="parchment">
      {cal.loading ? (
        <Skeleton className="h-24" />
      ) : !cal.events.length ? (
        <NoData>Defina o concurso principal.</NoData>
      ) : (
        <ol className="relative flex flex-col gap-2 pl-5">
          <span aria-hidden="true" className="absolute top-2 bottom-2 left-[7px] w-0.5 bg-parchment-3" />
          {cal.events.map((e) => (
            <li key={e.key} className="relative flex items-center gap-2">
              <span
                aria-hidden="true"
                className="absolute top-1.5 -left-5 h-3.5 w-3.5 rounded-full border-2 border-outline bg-violet"
              />
              <div className="flex-1">
                <p className="font-semibold">{e.label}</p>
                <p className="text-xs text-ink-soft">
                  {e.date
                    ? new Date(`${e.date}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
                    : 'A definir'}
                </p>
              </div>
              <span
                className={cn(
                  'min-w-14 border-2 border-outline px-1.5 text-center font-display text-sm font-bold',
                  e.days === null
                    ? 'bg-parchment-2'
                    : e.days < 0
                      ? 'bg-slate-300'
                      : e.days <= 30
                        ? 'bg-ruby text-parchment'
                        : 'bg-violet text-ink',
                )}
              >
                {e.days === null ? '—' : e.days < 0 ? 'Passou' : `D-${e.days}`}
              </span>
            </li>
          ))}
        </ol>
      )}
      <Link
        to="/app/concursos?aba=calendario"
        className="mt-2 block text-center text-sm font-bold text-blue-dark underline"
      >
        Ver cronograma completo →
      </Link>
    </Panel>
  );
}

function Performance({ d }: { d: D }) {
  const acc = d.performance.accuracy;
  const v = acc && acc.answered ? acc.correct / acc.answered : null;
  const r = 40;
  const c = 2 * Math.PI * r;
  const subj = d.campaign.subjects.filter((s) => s.accuracy !== null).slice(0, 5);
  const colors = [CHART.emerald, CHART.blue, CHART.gold, CHART.violet, CHART.ruby];
  return (
    <Panel
      icon="chart"
      title="Desempenho de Estudos"
      extra={
        <Link to="/app/desempenho" className="text-xs font-bold underline">
          Ver análise completa →
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative h-[124px] w-[124px] shrink-0">
          <svg
            viewBox="0 0 100 100"
            width="124"
            height="124"
            role="img"
            aria-label={`Acerto geral ${v === null ? 'sem dados' : fmtPct(v, 0)}`}
          >
            <circle cx="50" cy="50" r={r} fill="none" stroke="#1b1530" strokeWidth="16" />
            <circle cx="50" cy="50" r={r} fill="none" stroke="#2e3552" strokeWidth="11" />
            {v !== null ? (
              <circle
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke="#65B987"
                strokeWidth="11"
                strokeDasharray={`${v * c} ${c}`}
                transform="rotate(-90 50 50)"
              />
            ) : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-2xl font-bold">{v === null ? '—' : fmtPct(v, 0)}</span>
            <span className="text-[11px] text-muted">Acerto Geral</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {subj.length ? (
            subj.map((s, i) => (
              <HBar
                key={s.id}
                icon={subjectIcon(s.name)}
                label={s.name}
                value={s.accuracy}
                color={colors[i % colors.length]}
                labelWidth="w-28 sm:w-36"
              />
            ))
          ) : (
            <NoData>Resolva questões para ver o acerto por disciplina.</NoData>
          )}
        </div>
      </div>
    </Panel>
  );
}

function WeeklyEvolution({ d }: { d: D }) {
  const days = d.performance.last7Days;
  const total = (days ?? []).reduce((s, x) => s + x.minutes, 0);
  return (
    <Panel
      icon="chart"
      title="Evolução Semanal (Horas)"
      extra={<span className="font-display text-lg font-bold text-gold">{days ? fmtMin(total) : '—'}</span>}
    >
      {days ? (
        <BarLineChart
          labels={days.map((x) => weekdayShort(x.date))}
          bars={[
            {
              name: 'Horas',
              color: CHART.blue,
              values: days.map((x) => Math.round((x.minutes / 60) * 10) / 10),
            },
          ]}
          height={170}
          yUnit="h"
        />
      ) : (
        <NoData>Sem estudo registrado nos últimos 7 dias.</NoData>
      )}
    </Panel>
  );
}

const ACT_ICON: Record<D['activity'][number]['kind'], IconName> = {
  aula: 'check',
  questoes: 'target',
  edital: 'pdf',
  conquista: 'trophy',
  missao: 'chest',
};

function RecentActivity({ d }: { d: D }) {
  return (
    <Panel
      icon="cycle"
      title="Atividades Recentes"
      extra={
        <Link to="/app/desempenho" className="text-xs font-bold underline">
          Ver histórico →
        </Link>
      }
    >
      {d.activity.length ? (
        <ul className="flex flex-col gap-1.5 text-sm">
          {d.activity.slice(0, 5).map((a, i) => (
            <li key={i} className="flex items-center gap-2">
              <PixelIcon name={ACT_ICON[a.kind]} size={20} />
              <span className="flex-1 truncate">{a.text}</span>
              <span className="shrink-0 text-xs text-muted">{relTime(a.at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <NoData>Suas conquistas de estudo aparecerão aqui.</NoData>
      )}
    </Panel>
  );
}

function QuickBar({ d }: { d: D }) {
  const k = d.campaign.continue;
  const items: Array<{ to: string; icon: IconName; label: string }> = [
    {
      to: k
        ? k.status === 'ready'
          ? `/app/academia/aula/${k.lessonId}`
          : `/app/academia/aula/${k.lessonId}/plano`
        : '/app/academia',
      icon: 'openbook',
      label: 'Continuar Estudo',
    },
    { to: '/app/planejador', icon: 'calendar', label: 'Planejador' },
    { to: '/app/academia', icon: 'cap', label: 'Academia' },
    { to: '/app/simulados', icon: 'swords', label: 'Simulados' },
    { to: '/app/oraculo', icon: 'wizard', label: 'Oráculo IA' },
    { to: '/app/desempenho', icon: 'chart', label: 'Relatórios' },
    { to: '/app/conquistas', icon: 'trophy', label: 'Conquistas' },
    { to: '/app/heroi', icon: 'chest', label: 'Inventário' },
  ];
  return (
    <nav aria-label="Atalhos" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:col-span-12 xl:grid-cols-8">
      {items.map((i) => (
        <Link
          key={i.label}
          to={i.to}
          className="frame frame-sm frame-gold-night flex items-center justify-center gap-2 py-2 font-display font-bold text-parchment hover:brightness-125"
        >
          <PixelIcon name={i.icon} size={30} />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function DashboardPage() {
  useDocumentTitle('Central da Jornada');
  const dashboard = useDashboard();
  const profile = useProfile();
  const missions = useMissions();
  const journey = useQuery({ queryKey: ['journey'], queryFn: () => api<JourneyDto>('/api/journey') });
  const d = dashboard.data;
  const daily = missions.data?.daily ?? [];

  return (
    <>
      <BoardTitle
        icon="crown"
        title="Central da Jornada"
        subtitle="Sua base de comando para conquistar a aprovação."
        right={<DateChip />}
      />
      {dashboard.isLoading ? (
        <div
          className="grid gap-3 xl:grid-cols-12"
          aria-busy="true"
          aria-label="Carregando a Central da Jornada"
        >
          {[
            'xl:col-span-6',
            'xl:col-span-3',
            'xl:col-span-3',
            'xl:col-span-4',
            'xl:col-span-4',
            'xl:col-span-4',
          ].map((span, i) => (
            <Skeleton key={i} className={`h-[200px] ${span}`} />
          ))}
        </div>
      ) : dashboard.isError || !d ? (
        <PixelPanel>
          <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
        </PixelPanel>
      ) : (
        <div className="grid gap-3 xl:grid-cols-12">
          {!profile.data?.onboardingCompletedAt ? (
            <PixelPanel
              variant="violet"
              className="xl:col-span-12"
              as="aside"
              aria-label="Diagnóstico pendente"
            >
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
                <PixelIcon name="wizard" size={48} />
                <p className="flex-1">
                  <strong className="font-display text-lg text-gold">O Oráculo aguarda você.</strong> Conclua
                  o diagnóstico inicial para registrar sua disponibilidade e seus objetivos.
                </p>
                <PixelLinkButton to="/onboarding" variant="ai" icon="arrowright">
                  Continuar diagnóstico
                </PixelLinkButton>
              </div>
            </PixelPanel>
          ) : null}
          <ActiveContest d={d} journey={journey.data} />
          <KpiQuad d={d} />
          <StreakCard d={d} />

          <div className="grid gap-3 lg:grid-cols-3 xl:col-span-12">
            <MyDayMini />
            <Panel
              icon="flag"
              title="Missões de Hoje"
              tone="parchment"
              extra={
                <span className="border-2 border-outline bg-night px-2 text-xs font-bold text-parchment">
                  {daily.filter((m) => m.done).length} de {daily.length} concluídas
                </span>
              }
            >
              {missions.isLoading ? <Skeleton className="h-28" /> : <MissionList missions={daily} compact />}
            </Panel>
            <NextMilestone journey={journey.data} />
          </div>

          <div className="grid gap-3 lg:grid-cols-3 xl:col-span-12">
            <AtlasSearch />
            <ArchiveMini />
            <CalendarMini />
          </div>

          <div className="grid gap-3 lg:grid-cols-3 xl:col-span-12">
            <Performance d={d} />
            <WeeklyEvolution d={d} />
            <RecentActivity d={d} />
          </div>

          <QuickBar d={d} />
        </div>
      )}
    </>
  );
}
