import { Link } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { POSITION_LEVELS } from '@shared/schemas/contest';
import { WEEKDAYS } from '@shared/schemas/profile';
import { useDashboard, useProfile } from '@/lib/session';
import { useMissions } from '@/lib/academia';
import { MissionList } from '@/features/gamification/MissionList';
import { errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { AchievementBadge, LevelBadge, StatusBadge, XPBar } from '@/components/ui/Game';
import { PixelLinkButton } from '@/components/ui/Button';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { HeroAlcove } from '@/components/pixel/HeroAlcove';
import { formatMinutes } from '@/features/profile/AvailabilityEditor';
import { cn } from '@/lib/cn';
import { Ring } from './Ring';
import { CampaignCard, RhythmCard, SubjectsMapCard } from './Campaign';

function formatCivilDate(d: string): string {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

function todayLabel(tz: string | undefined): string {
  const s = new Intl.DateTimeFormat('pt-BR', {
    timeZone: tz ?? 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  return s
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/ de (\p{L})/gu, (_, c: string) => ` de ${c.toUpperCase()}`);
}

/** Faixa de título da página (escudo + título + subtítulo + data), como no protótipo. */
function JourneyHeader({ tz }: { tz: string | undefined }) {
  return (
    <header className="frame frame-gold-night mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span
          className="flex h-14 w-12 shrink-0 items-center justify-center bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold),0_0_0_2px_var(--color-outline)]"
          style={{ clipPath: 'polygon(0 0,100% 0,100% 70%,50% 100%,0 70%)' }}
        >
          <PixelIcon name="castle" size={32} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-4xl">Central da Jornada</h1>
        <p className="hidden items-center gap-2 font-display text-lg text-parchment md:flex">
          <span className="text-gold">›</span> Sua base de comando para a aprovação.
        </p>
      </div>
      <p className="flex items-center gap-2 self-start border-2 border-gold-dark bg-night px-3 py-1 font-display text-sm sm:self-auto">
        <PixelIcon name="calendar" size={20} /> {todayLabel(tz)}
      </p>
    </header>
  );
}

const STATS: Array<{
  key: keyof DashboardDto['hero']['stats'];
  label: string;
  icon: IconName;
  fmt: (v: number | null) => string;
}> = [
  { key: 'daysOnJourney', label: 'Dias de jornada', icon: 'flag', fmt: (v) => String(v ?? 0) },
  { key: 'contests', label: 'Concursos', icon: 'temple', fmt: (v) => String(v ?? 0) },
  {
    key: 'weeklyMinutes',
    label: 'Horas/semana',
    icon: 'hourglass',
    fmt: (v) => (v == null ? '—' : formatMinutes(v).replace('Descanso', '0h')),
  },
  { key: 'achievements', label: 'Conquistas', icon: 'trophy', fmt: (v) => String(v ?? 0) },
];

function HeroCard({ hero }: { hero: DashboardDto['hero'] }) {
  return (
    <ParchmentCard
      title="Minha Jornada"
      icon="helmet"
      action={<LevelBadge level={hero.level} />}
      className="lg:col-span-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row">
        <Link
          to="/app/heroi"
          className={`frame frame-sm mx-auto block shrink-0 self-start p-0 ${hero.avatarDisplay === 'photo' ? 'frame-gold' : 'frame-stone'}`}
          aria-label="Abrir Meu Herói"
        >
          {hero.avatarDisplay === 'photo' ? (
            // Retrato quadrado (o recorte é escolhido pelo usuário), sem cortes adicionais.
            <HeroPortrait
              avatar={hero.avatar}
              display="photo"
              photoVersion={hero.photoUpdatedAt}
              size={168}
              spriteScale={3}
              label={`Retrato de ${hero.displayName}`}
            />
          ) : (
            <HeroAlcove className="h-[176px] w-[152px]">
              <HeroPortraitSprite hero={hero} />
            </HeroAlcove>
          )}
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div>
            <p className="truncate font-display text-2xl font-bold">{hero.displayName}</p>
            <p className="font-display text-violet-dark">{hero.title}</p>
          </div>
          <div className="bg-surface p-2 text-parchment">
            <XPBar xp={hero.xp} currentLevelXp={hero.currentLevelXp} nextLevelXp={hero.nextLevelXp} compact />
          </div>
          <ul className="grid grid-cols-2 gap-1.5">
            {STATS.map((s) => (
              <li
                key={s.key}
                className="flex min-w-0 items-center gap-1.5 border-2 border-parchment-3 bg-[#fbf3de] px-1.5 py-1.5"
              >
                <PixelIcon name={s.icon} size={24} className="shrink-0" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-display text-lg leading-none font-bold">
                    {s.fmt(hero.stats[s.key])}
                  </span>
                  <span className="text-[0.7rem] leading-tight font-semibold text-ink-soft">{s.label}</span>
                </span>
              </li>
            ))}
          </ul>
          {hero.xp === 0 ? (
            <p className="text-xs text-ink-soft">Seu XP nasce de estudo real: aulas, questões e revisões.</p>
          ) : null}
        </div>
      </div>
    </ParchmentCard>
  );
}

function HeroPortraitSprite({ hero }: { hero: DashboardDto['hero'] }) {
  return (
    <HeroPortrait
      avatar={hero.avatar}
      display="avatar"
      photoVersion={null}
      size={130}
      spriteScale={3.25}
      className="bg-transparent"
    />
  );
}

function ContestCard({
  contest,
  coverage,
}: {
  contest: DashboardDto['primaryContest'];
  coverage: number | null;
}) {
  return (
    <ParchmentCard
      title="Concurso Principal"
      icon="temple"
      ribbon="blue"
      className="lg:col-span-5"
      action={
        contest ? (
          <PixelLinkButton to="/app/concursos" variant="ai" size="sm">
            Alterar
          </PixelLinkButton>
        ) : null
      }
    >
      {!contest ? (
        <EmptyState
          tone="parchment"
          icon="flag"
          title="Nenhum concurso definido"
          description="Cadastre o concurso e o cargo que você quer conquistar."
          action={
            <PixelLinkButton to="/app/concursos/novo" variant="primary" icon="flag">
              Cadastrar concurso
            </PixelLinkButton>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center border-2 border-outline bg-surface">
              <PixelIcon name="temple" size={40} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-xl font-bold leading-tight">{contest.agency}</p>
              <p className="font-semibold">{contest.positionName}</p>
              {contest.level ? (
                <p className="text-sm text-ink-soft">{POSITION_LEVELS[contest.level]}</p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-y-2 border-parchment-3 py-2 text-sm">
            <span className="flex items-center gap-1">
              <PixelIcon name="calendar" size={20} /> Prova:{' '}
              <strong>{contest.examDate ? formatCivilDate(contest.examDate) : 'a definir'}</strong>
            </span>
            {contest.daysUntilExam !== null ? (
              contest.daysUntilExam > 0 ? (
                <StatusBadge tone={contest.daysUntilExam <= 30 ? 'danger' : 'success'}>
                  {contest.daysUntilExam} dias
                </StatusBadge>
              ) : contest.daysUntilExam === 0 ? (
                <StatusBadge tone="warning">Hoje!</StatusBadge>
              ) : (
                <StatusBadge tone="future">Data passada</StatusBadge>
              )
            ) : null}
            <span className="ml-auto flex items-center gap-1">
              <PixelIcon name="scroll" size={20} /> Banca: <strong>{contest.boardName ?? '—'}</strong>
            </span>
          </div>
          <div>
            <p className="flex items-center justify-between gap-2 font-display font-bold">
              Progresso Geral do Edital
              {contest.edital.subjects > 0 ? (
                <StatusBadge tone={contest.edital.isCurrent ? 'success' : 'future'}>
                  {contest.edital.isCurrent ? 'Vigente' : 'Edital anterior'}
                </StatusBadge>
              ) : null}
            </p>
            <div className="pixel-bar my-1" aria-hidden="true">
              <span className="bg-emerald" style={{ width: `${(coverage ?? 0) * 100}%` }} />
            </div>
            {contest.edital.subjects > 0 ? (
              <p className="text-xs text-ink-soft">
                {Math.round((coverage ?? 0) * contest.edital.topics)} de {contest.edital.topics} tópicos
                estudados · {contest.edital.subjects} disciplinas. Avança com as aulas concluídas na Academia.
              </p>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-ink-soft">
                  {contest.edital.status === 'review'
                    ? 'Edital lido: falta conferir e aprovar.'
                    : 'Importe o edital (vigente ou anterior) para montar o programa.'}
                </p>
                <PixelLinkButton to="/app/editais" size="sm" variant="ai" icon="scroll">
                  {contest.edital.status === 'review' ? 'Conferir' : 'Importar edital'}
                </PixelLinkButton>
              </div>
            )}
          </div>
        </div>
      )}
    </ParchmentCard>
  );
}

function PerformanceCard({ perf }: { perf: DashboardDto['performance'] }) {
  const accuracy =
    perf.accuracy && perf.accuracy.answered > 0 ? perf.accuracy.correct / perf.accuracy.answered : null;
  const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const max = Math.max(60, ...(perf.last7Days ?? []).map((d) => d.minutes));
  return (
    <PixelPanel title="Desempenho Geral" icon="chart" className="lg:col-span-3">
      <div className="grid grid-cols-3 gap-1">
        <Ring label="Acertos" value={accuracy} color="#65B987" />
        <Ring
          label="Aulas"
          value={
            perf.lessonsCompleted
              ? perf.lessonsCompleted.done / Math.max(1, perf.lessonsCompleted.total)
              : null
          }
          color="#75A9DF"
        />
        <Ring label="Edital" value={perf.syllabusCoverage} color="#A48CD9" />
      </div>
      <div className="mt-3 border-t-2 border-outline/60 pt-2">
        <p className="mb-1 flex items-center gap-2 font-display text-sm font-bold text-gold">
          <PixelIcon name="chart" size={16} /> Últimos 7 dias
        </p>
        <div
          className="flex h-16 items-end gap-1.5"
          aria-label={
            perf.last7Days
              ? 'Minutos de estudo registrados (estimados) nos últimos 7 dias'
              : 'Sem registros de estudo ainda'
          }
        >
          {days.map((d, i) => {
            const m = perf.last7Days?.[i]?.minutes ?? 0;
            return (
              <div key={d} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className={cn('w-full', m > 0 ? 'bg-emerald' : 'border-2 border-dashed border-surface-3')}
                  style={{ height: m > 0 ? `${(m / max) * 48}px` : '6px' }}
                />
                <span className="text-[0.65rem] text-muted">{d}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-1 text-center text-xs text-muted">
          {perf.last7Days ? '' : 'Sem registros ainda — ausência de dados não é desempenho zero.'}
        </p>
      </div>
    </PixelPanel>
  );
}

const MISSION_META: Record<string, { icon: IconName; release?: string }> = {
  onboarding: { icon: 'wizard' },
  contest: { icon: 'flag' },
  edital: { icon: 'scroll' },
  plan: { icon: 'anvil' },
};

function MissionsCard({ missions }: { missions: DashboardDto['setupMissions'] }) {
  const daily = useMissions();
  if (missions.every((m) => m.done) && daily.data) {
    const dd = daily.data.daily;
    return (
      <ParchmentCard
        title="Missões de Hoje"
        icon="target"
        className="lg:col-span-5"
        action={
          <span className="font-display text-sm font-bold">
            {dd.filter((m) => m.done).length} de {dd.length} concluídas
          </span>
        }
      >
        <div className="mb-3 flex gap-1" aria-hidden="true">
          {dd.map((m) => (
            <span
              key={m.code}
              className={cn('h-3 flex-1 border-2 border-outline', m.done ? 'bg-emerald' : 'bg-parchment-2')}
            />
          ))}
        </div>
        <MissionList missions={dd} compact />
      </ParchmentCard>
    );
  }
  const done = missions.filter((m) => m.done).length;
  return (
    <ParchmentCard
      title="Missões da Jornada"
      icon="target"
      className="lg:col-span-5"
      action={
        <span className="font-display text-sm font-bold">
          {done} de {missions.length} concluídas
        </span>
      }
    >
      <div className="mb-3 flex gap-1" aria-hidden="true">
        {missions.map((m) => (
          <span
            key={m.id}
            className={cn('h-3 flex-1 border-2 border-outline', m.done ? 'bg-emerald' : 'bg-parchment-2')}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-1.5">
        {missions.map((m) => {
          const meta = MISSION_META[m.id] ?? { icon: 'scroll' as IconName };
          const row = (
            <>
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center border-2 border-outline',
                  m.done ? 'bg-emerald' : 'bg-[#fffaf0]',
                )}
                aria-hidden="true"
              >
                {m.done ? (
                  <PixelIcon name="check" size={18} />
                ) : !m.available ? (
                  <PixelIcon name="lock" size={14} />
                ) : null}
              </span>
              <PixelIcon name={meta.icon} size={24} />
              <span className={cn('flex-1 font-semibold', m.done && 'line-through decoration-2 opacity-70')}>
                {m.title}
              </span>
              <span className="sr-only">
                {m.done ? '(concluída)' : m.available ? '(pendente)' : '(indisponível nesta versão)'}
              </span>
              {m.done ? (
                <StatusBadge tone="success">Feito</StatusBadge>
              ) : m.available ? (
                <StatusBadge tone="info">Iniciar ›</StatusBadge>
              ) : (
                <StatusBadge tone="future">{meta.release}</StatusBadge>
              )}
            </>
          );
          const cls = cn(
            'flex min-h-[46px] items-center gap-2 border-2 px-2 text-ink',
            m.done ? 'border-emerald-dark/40 bg-[#dcefd9]' : 'border-parchment-3 bg-[#fbf3de]',
          );
          return (
            <li key={m.id}>
              {m.href && m.available && !m.done ? (
                <Link to={m.href} className={cn(cls, 'hover:border-gold-dark hover:bg-[#fff6dc]')}>
                  {row}
                </Link>
              ) : (
                <div className={cls}>{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </ParchmentCard>
  );
}

function WeekCard({
  availability,
  last7,
}: {
  availability: DashboardDto['availability'];
  last7: DashboardDto['performance']['last7Days'];
}) {
  const done = new Map<number, number>();
  for (const x of last7 ?? []) {
    const [y, mo, da] = x.date.split('-').map(Number) as [number, number, number];
    done.set(new Date(Date.UTC(y, mo - 1, da)).getUTCDay(), x.minutes);
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  const max = availability ? Math.max(60, ...availability.minutesByWeekday) : 60;
  const COLORS = ['bg-emerald', 'bg-blue', 'bg-violet', 'bg-gold', 'bg-ruby', 'bg-emerald', 'bg-blue'];
  return (
    <ParchmentCard
      title="Semana de Estudos"
      icon="calendar"
      ribbon="emerald"
      className="lg:col-span-4"
      action={
        <PixelLinkButton to="/app/configuracoes" size="sm" variant="ai">
          Ajustar
        </PixelLinkButton>
      }
    >
      {!availability ? (
        <EmptyState
          tone="parchment"
          icon="hourglass"
          title="Disponibilidade não informada"
          description="Informe quanto tempo pode estudar por dia."
          action={
            <PixelLinkButton to="/onboarding" variant="secondary">
              Informar
            </PixelLinkButton>
          }
        />
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {order.map((d, i) => {
              const m = availability.minutesByWeekday[d] ?? 0;
              return (
                <li key={d} className="grid grid-cols-[28px_76px_1fr_auto] items-center gap-2 text-sm">
                  <PixelIcon name={m === 0 ? 'heart' : 'books'} size={24} />
                  <span className="font-display font-bold">{WEEKDAYS[d]}</span>
                  <div className="pixel-bar" aria-hidden="true">
                    <span
                      className={m === 0 ? 'bg-surface-3' : COLORS[i]}
                      style={{ width: m === 0 ? '100%' : `${(m / max) * 100}%` }}
                    />
                  </div>
                  <span className="w-[68px] text-right font-semibold">
                    {m === 0 ? 'Descanso' : `${formatMinutes(done.get(d) ?? 0)} / ${formatMinutes(m)}`}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-ink-soft">
            Realizado (últimos 7 dias, estimado pelas etapas de aula e avaliações) / disponível — total{' '}
            {formatMinutes(availability.weeklyMinutes)}.
          </p>
        </>
      )}
    </ParchmentCard>
  );
}

function AchievementsCard({ items }: { items: DashboardDto['achievements'] }) {
  return (
    <PixelPanel title="Conquistas Recentes" icon="trophy" className="lg:col-span-3">
      {items.length === 0 ? (
        <EmptyState
          icon="chest"
          title="Baú ainda vazio"
          description="Conquistas vêm de marcos reais: primeira aula, primeira avaliação, módulo completo."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {items.map((a) => (
            <AchievementBadge key={a.code} title={a.title} earnedAt={a.earnedAt} />
          ))}
        </div>
      )}
    </PixelPanel>
  );
}

const QUICK: Array<{ label: string; icon: IconName; to?: string; release?: string; highlight?: boolean }> = [
  { label: 'Continuar Estudos', icon: 'scroll', to: '/app/hoje', highlight: true },
  { label: 'Academia Legacy', icon: 'openbook', to: '/app/academia' },
  { label: 'Arena de Questões', icon: 'swords', to: '/app/questoes' },
  { label: 'Planejador de Estudos', icon: 'calendar', to: '/app/planejador' },
  { label: 'Observatório Desempenho', icon: 'chart', to: '/app/desempenho' },
  { label: 'Mapa da Jornada', icon: 'map', to: '/app/jornada' },
  { label: 'Minhas Conquistas', icon: 'chest', to: '/app/conquistas' },
];

function QuickAccess() {
  return (
    <section aria-labelledby="atalhos" className="lg:col-span-12">
      <h2 id="atalhos" className="sr-only">
        Acessos rápidos
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {QUICK.map((q) => (
          <li key={q.label}>
            {q.to ? (
              <Link
                to={q.to}
                className={cn(
                  'frame flex min-h-[132px] flex-col items-center justify-center gap-2 text-center transition hover:-translate-y-0.5 hover:brightness-110',
                  q.highlight ? 'frame-violet' : 'frame-gold',
                )}
              >
                <PixelIcon name={q.icon} size={56} />
                <span className="font-display text-lg leading-tight font-bold text-parchment text-shadow-pixel">
                  {q.label}
                </span>
              </Link>
            ) : (
              <div
                className="frame frame-stone flex min-h-[132px] flex-col items-center justify-center gap-1 text-center"
                aria-label={`${q.label} — disponível na ${q.release}`}
              >
                <PixelIcon name={q.icon} size={48} className="opacity-60 grayscale-[50%]" />
                <span className="font-display leading-tight font-bold text-parchment/80">{q.label}</span>
                <StatusBadge tone="future">
                  <PixelIcon name="lock" size={12} /> {q.release}
                </StatusBadge>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DashboardPage() {
  useDocumentTitle('Central da Jornada');
  const dashboard = useDashboard();
  const profile = useProfile();
  const d = dashboard.data;

  return (
    <>
      <JourneyHeader tz={profile.data?.timezone} />
      {dashboard.isLoading ? (
        <div
          className="grid gap-4 lg:grid-cols-12"
          aria-busy="true"
          aria-label="Carregando a Central da Jornada"
        >
          {[
            'lg:col-span-5',
            'lg:col-span-4',
            'lg:col-span-3',
            'lg:col-span-5',
            'lg:col-span-4',
            'lg:col-span-3',
          ].map((span, i) => (
            <Skeleton key={i} className={`h-[260px] ${span}`} />
          ))}
        </div>
      ) : dashboard.isError || !d ? (
        <PixelPanel>
          <ErrorState message={errorMessage(dashboard.error)} onRetry={() => dashboard.refetch()} />
        </PixelPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {!profile.data?.onboardingCompletedAt ? (
            <PixelPanel
              variant="violet"
              className="lg:col-span-12"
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
          <CampaignCard c={d.campaign} hero={d.hero} />
          <HeroCard hero={d.hero} />
          <SubjectsMapCard c={d.campaign} />
          <RhythmCard c={d.campaign} />
          <ContestCard contest={d.primaryContest} coverage={d.performance.syllabusCoverage} />
          <PerformanceCard perf={d.performance} />
          <MissionsCard missions={d.setupMissions} />
          <WeekCard availability={d.availability} last7={d.performance.last7Days} />
          <AchievementsCard items={d.achievements} />
          <QuickAccess />
        </div>
      )}
    </>
  );
}
