import { Link } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { POSITION_LEVELS } from '@shared/schemas/contest';
import { WEEKDAYS } from '@shared/schemas/profile';
import { useDashboard, useProfile } from '@/lib/session';
import { errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import {
  AchievementBadge,
  LevelBadge,
  ProgressBar,
  QuestCard,
  StatusBadge,
  XPBar,
} from '@/components/ui/Game';
import { PixelLinkButton } from '@/components/ui/Button';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { formatMinutes } from '@/features/profile/AvailabilityEditor';
import type { AvatarConfig } from '@shared/schemas/profile';
import { Ring } from './Ring';

function formatCivilDate(d: string): string {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

function todayLabel(tz: string | undefined): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: tz ?? 'America/Sao_Paulo',
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function HeroCard({ hero }: { hero: DashboardDto['hero'] }) {
  const toNext = hero.nextLevelXp - hero.xp;
  return (
    <ParchmentCard
      title="Minha Jornada"
      icon="helmet"
      action={<LevelBadge level={hero.level} />}
      className="lg:col-span-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="frame frame-stone mx-auto flex h-[150px] w-[132px] shrink-0 items-end justify-center bg-surface-2">
          <HeroSprite
            avatar={hero.avatar as AvatarConfig | null}
            scale={5}
            title={`Avatar de ${hero.displayName}`}
          />
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <div>
            <p className="font-display text-2xl font-bold">{hero.displayName}</p>
            <p className="font-display text-violet-dark">{hero.title}</p>
          </div>
          <div className="bg-surface p-2 text-parchment">
            <XPBar xp={hero.xp} currentLevelXp={hero.currentLevelXp} nextLevelXp={hero.nextLevelXp} />
          </div>
          <p className="text-sm text-ink-soft">
            {hero.xp === 0
              ? 'Seu XP nasce de estudo real: aulas concluídas, questões resolvidas e revisões feitas.'
              : `Faltam ${toNext.toLocaleString('pt-BR')} XP para o nível ${hero.level + 1}.`}
          </p>
          <Link
            to="/app/heroi"
            className="inline-flex items-center gap-1 text-sm font-semibold text-blue-dark underline underline-offset-4"
          >
            <PixelIcon name="user" size={16} /> Personalizar herói
          </Link>
        </div>
      </div>
    </ParchmentCard>
  );
}

function ContestCard({ contest }: { contest: DashboardDto['primaryContest'] }) {
  return (
    <ParchmentCard
      title="Concurso Principal"
      icon="temple"
      ribbon="blue"
      className="lg:col-span-4"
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
          description="Cadastre o concurso e o cargo que você quer conquistar. Você pode fazer isso agora ou quando preferir."
          action={
            <PixelLinkButton to="/app/concursos/novo" variant="primary" icon="flag">
              Cadastrar concurso
            </PixelLinkButton>
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-outline bg-surface">
              <PixelIcon name="temple" size={32} />
            </span>
            <div>
              <p className="font-display text-xl font-bold">{contest.agency}</p>
              <p className="font-semibold">{contest.positionName}</p>
              {contest.level ? (
                <p className="text-sm text-ink-soft">{POSITION_LEVELS[contest.level]}</p>
              ) : null}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="border-2 border-parchment-3 bg-[#fbf3de] p-2">
              <dt className="text-ink-soft">Banca</dt>
              <dd className="font-bold">{contest.boardName ?? 'Não informada'}</dd>
            </div>
            <div className="border-2 border-parchment-3 bg-[#fbf3de] p-2">
              <dt className="text-ink-soft">Prova</dt>
              <dd className="font-bold">
                {contest.examDate ? formatCivilDate(contest.examDate) : 'Data não informada'}
              </dd>
            </div>
          </dl>
          {contest.daysUntilExam !== null ? (
            <p className="font-display text-lg font-bold">
              {contest.daysUntilExam > 0 ? (
                <StatusBadge tone={contest.daysUntilExam <= 30 ? 'danger' : 'success'} className="text-sm">
                  Faltam {contest.daysUntilExam} {contest.daysUntilExam === 1 ? 'dia' : 'dias'}
                </StatusBadge>
              ) : contest.daysUntilExam === 0 ? (
                <StatusBadge tone="warning" className="text-sm">
                  A prova é hoje!
                </StatusBadge>
              ) : (
                <StatusBadge tone="future" className="text-sm">
                  Data da prova já passou
                </StatusBadge>
              )}
            </p>
          ) : null}
          <div className="border-t-2 border-parchment-3 pt-2">
            <p className="font-semibold">Progresso do edital</p>
            <p className="text-sm text-ink-soft">
              Disponível após importar e conferir o edital no Arquivo Real (v0.2).
            </p>
          </div>
        </div>
      )}
    </ParchmentCard>
  );
}

function PerformanceCard({ perf }: { perf: DashboardDto['performance'] }) {
  const accuracy =
    perf.accuracy && perf.accuracy.answered > 0 ? perf.accuracy.correct / perf.accuracy.answered : null;
  const noData = perf.accuracy === null && perf.lessonsCompleted === null && perf.syllabusCoverage === null;
  return (
    <PixelPanel title="Desempenho Geral" icon="chart" className="lg:col-span-3">
      <div className="grid grid-cols-3 gap-1 lg:grid-cols-1 xl:grid-cols-3">
        <Ring
          label="Acertos"
          value={accuracy}
          color="#65B987"
          detail={perf.accuracy ? `${perf.accuracy.correct}/${perf.accuracy.answered}` : undefined}
        />
        <Ring label="Aulas" value={perf.lessonsCompleted === null ? null : 0} color="#75A9DF" />
        <Ring label="Edital" value={perf.syllabusCoverage} color="#A48CD9" />
      </div>
      {noData ? (
        <p className="mt-2 text-center text-sm text-muted">
          Ainda não há evidências de estudo. Os indicadores serão calculados a partir das suas aulas e
          avaliações — ausência de dados não é desempenho zero.
        </p>
      ) : null}
    </PixelPanel>
  );
}

function MissionsCard({ missions }: { missions: DashboardDto['setupMissions'] }) {
  const done = missions.filter((m) => m.done).length;
  const RELEASE: Record<string, string> = { edital: 'v0.2', plan: 'v0.4' };
  const ICON: Record<string, IconName> = {
    onboarding: 'user',
    contest: 'flag',
    edital: 'scroll',
    plan: 'calendar',
  };
  return (
    <ParchmentCard
      title="Missões Iniciais"
      icon="target"
      className="lg:col-span-5"
      action={
        <span className="font-display font-bold">
          {done} de {missions.length} concluídas
        </span>
      }
    >
      <div className="mb-3 bg-surface p-2 text-parchment">
        <ProgressBar
          label="Preparação do reino"
          value={done}
          max={missions.length}
          valueText={`${done}/${missions.length}`}
        />
      </div>
      <div className="flex flex-col gap-2">
        {missions.map((m) => (
          <QuestCard
            key={m.id}
            title={m.title}
            done={m.done}
            available={m.available}
            href={m.href}
            icon={ICON[m.id]}
            release={RELEASE[m.id]}
          />
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-soft">
        Missões diárias com recompensas de XP chegarão junto com o plano de estudos. Recompensas só serão
        concedidas por atividades reais.
      </p>
    </ParchmentCard>
  );
}

function WeekCard({ availability }: { availability: DashboardDto['availability'] }) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const max = availability ? Math.max(60, ...availability.minutesByWeekday) : 60;
  return (
    <ParchmentCard title="Semana de Estudos" icon="calendar" ribbon="emerald" className="lg:col-span-4">
      {!availability ? (
        <EmptyState
          tone="parchment"
          icon="hourglass"
          title="Disponibilidade não informada"
          description="Informe quanto tempo você pode estudar por dia para que o planejamento respeite sua rotina."
          action={
            <PixelLinkButton to="/onboarding" variant="secondary">
              Informar disponibilidade
            </PixelLinkButton>
          }
        />
      ) : (
        <>
          <p className="mb-2 text-sm text-ink-soft">
            Disponibilidade declarada:{' '}
            <strong className="text-ink">{formatMinutes(availability.weeklyMinutes)}</strong> por semana.
          </p>
          <ul className="flex flex-col gap-1.5">
            {order.map((d) => {
              const m = availability.minutesByWeekday[d] ?? 0;
              return (
                <li key={d} className="grid grid-cols-[68px_1fr_76px] items-center gap-2 text-sm">
                  <span className="font-display font-bold">{WEEKDAYS[d]}</span>
                  <div className="pixel-bar" aria-hidden="true">
                    <span className="bg-blue" style={{ width: `${(m / max) * 100}%` }} />
                  </div>
                  <span className="text-right font-semibold">{formatMinutes(m)}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-ink-soft">
            Horas planejadas e realizadas aparecerão quando o Planejador (v0.4) gerar e você aprovar seu
            plano.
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
          description="Conquistas são concedidas por marcos reais, como concluir sua primeira aula ou avaliação."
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

const QUICK: Array<{ label: string; icon: IconName; to?: string; release?: string }> = [
  { label: 'Continuar Estudos', icon: 'scroll', release: 'v0.5' },
  { label: 'Academia Legacy', icon: 'cap', release: 'v0.5' },
  { label: 'Arena de Questões', icon: 'swords', release: 'v0.6' },
  { label: 'Planejador de Estudos', icon: 'calendar', release: 'v0.4' },
  { label: 'Observatório', icon: 'chart', release: 'v0.8' },
  { label: 'Mapa da Jornada', icon: 'map', release: 'v0.9' },
  { label: 'Meus Concursos', icon: 'atlas', to: '/app/concursos' },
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
                className="frame frame-gold flex min-h-[120px] flex-col items-center justify-center gap-2 text-center hover:brightness-110"
              >
                <PixelIcon name={q.icon} size={48} />
                <span className="font-display font-bold">{q.label}</span>
              </Link>
            ) : (
              <div
                className="frame frame-stone relative flex min-h-[120px] flex-col items-center justify-center gap-2 text-center opacity-80"
                aria-label={`${q.label} — disponível na ${q.release}`}
              >
                <PixelIcon name={q.icon} size={48} className="grayscale-[60%]" />
                <span className="font-display font-bold">{q.label}</span>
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
      <PageHeader
        icon="castle"
        title="Central da Jornada"
        subtitle="Sua base de comando para a aprovação."
        action={
          <p className="flex items-center gap-2 border-2 border-outline bg-surface px-3 py-1 font-display text-sm capitalize">
            <PixelIcon name="calendar" size={20} /> {todayLabel(profile.data?.timezone)}
          </p>
        }
      />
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
          <HeroCard hero={d.hero} />
          <ContestCard contest={d.primaryContest} />
          <PerformanceCard perf={d.performance} />
          <MissionsCard missions={d.setupMissions} />
          <WeekCard availability={d.availability} />
          <AchievementsCard items={d.achievements} />
          <QuickAccess />
        </div>
      )}
    </>
  );
}
