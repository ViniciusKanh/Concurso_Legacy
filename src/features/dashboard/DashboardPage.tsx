import { useDashboard, useProfile } from '@/lib/session';
import { useMissions } from '@/lib/academia';
import { errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelPanel } from '@/components/ui/Panel';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelLinkButton } from '@/components/ui/Button';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import {
  CentralTitle,
  FeaturedLesson,
  HeroRhythm,
  MainContest,
  OracleCard,
  RecentAchievements,
  SceneCard,
  StatRow,
  StudyWeek,
  SubjectsMap,
  TodayMissions,
} from './Central';

/** T05 — Central da Jornada: primeira tela do usuário, composta como no protótipo e com dados reais. */
export function DashboardPage() {
  useDocumentTitle('Central da Jornada');
  const dashboard = useDashboard();
  const profile = useProfile();
  const missions = useMissions();
  const d = dashboard.data;
  const lc = d?.performance.lessonsCompleted;
  const subtitle =
    !d || d.hero.xp === 0
      ? 'Sua jornada começa aqui.'
      : `Continue construindo seu legado, ${d.hero.displayName.split(' ')[0]}.`;

  return (
    <>
      <CentralTitle subtitle={subtitle} />
      {dashboard.isLoading ? (
        <div
          className="grid gap-4 lg:grid-cols-12"
          aria-busy="true"
          aria-label="Carregando a Central da Jornada"
        >
          {[
            'lg:col-span-4',
            'lg:col-span-4',
            'lg:col-span-4',
            'lg:col-span-12',
            'lg:col-span-8',
            'lg:col-span-4',
          ].map((span, i) => (
            <Skeleton key={i} className={`h-[200px] ${span}`} />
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
          <SceneCard hero={d.hero} progress={lc && lc.total ? lc.done / lc.total : 0} />
          <FeaturedLesson c={d.campaign} />
          <MainContest contest={d.primaryContest} />
          <StatRow d={d} />
          <SubjectsMap c={d.campaign} />
          <TodayMissions daily={missions.data?.daily} setup={d.setupMissions} />
          <StudyWeek availability={d.availability} last7={d.performance.last7Days} />
          <HeroRhythm c={d.campaign} />
          <RecentAchievements items={d.achievements} />
          <OracleCard />
        </div>
      )}
    </>
  );
}
