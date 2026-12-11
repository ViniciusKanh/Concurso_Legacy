import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet, ScrollRestoration } from 'react-router';
import { LoadingState } from '@/components/ui/Feedback';
import { AppShell } from '@/components/layout/AppShell';
import { FUTURE_ITEMS } from '@/components/layout/navigation';
import { LandingPage } from '@/features/landing/LandingPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { RecoverPage } from '@/features/auth/RecoverPage';
import { VerifyPage } from '@/features/auth/VerifyPage';
import { RedirectIfAuthenticated, RequireAdmin, RequireAuth } from '@/features/auth/guards';
import { FuturePage } from '@/features/system/FuturePage';
import { NotFoundPage } from '@/features/system/NotFoundPage';
import { AgeGatePage } from '@/features/auth/AgeGatePage';
import { RouteErrorPage } from '@/features/system/RouteErrorPage';
import { FaqPage, StatusPage } from '@/features/system/PublicPages';

const OnboardingPage = lazy(() =>
  import('@/features/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const ContestsPage = lazy(() =>
  import('@/features/contests/ContestsPage').then((m) => ({ default: m.ContestsPage })),
);
const NewContestPage = lazy(() =>
  import('@/features/contests/NewContestPage').then((m) => ({ default: m.NewContestPage })),
);
const TutorHallPage = lazy(() =>
  import('@/features/tutors/TutorHallPage').then((m) => ({ default: m.TutorHallPage })),
);
const HeroPage = lazy(() => import('@/features/hero/HeroPage').then((m) => ({ default: m.HeroPage })));
const OraclePage = lazy(() =>
  import('@/features/oracle/OraclePage').then((m) => ({ default: m.OraclePage })),
);
const EditaisPage = lazy(() =>
  import('@/features/editais/EditaisPage').then((m) => ({ default: m.EditaisPage })),
);
const EditalReviewPage = lazy(() =>
  import('@/features/editais/EditalReviewPage').then((m) => ({ default: m.EditalReviewPage })),
);
const JourneyPage = lazy(() =>
  import('@/features/journey/JourneyPage').then((m) => ({ default: m.JourneyPage })),
);
const SkillTreePage = lazy(() =>
  import('@/features/skills/SkillTreePage').then((m) => ({ default: m.SkillTreePage })),
);
const PlannerPage = lazy(() =>
  import('@/features/planner/PlannerPage').then((m) => ({ default: m.PlannerPage })),
);
const ObservatoryPage = lazy(() =>
  import('@/features/observatory/ObservatoryPage').then((m) => ({ default: m.ObservatoryPage })),
);
const AcademiaPage = lazy(() =>
  import('@/features/academia/AcademiaPage').then((m) => ({ default: m.AcademiaPage })),
);
const ForgePage = lazy(() => import('@/features/academia/ForgePage').then((m) => ({ default: m.ForgePage })));
const SubjectPage = lazy(() =>
  import('@/features/academia/SubjectPage').then((m) => ({ default: m.SubjectPage })),
);
const LessonPlanPage = lazy(() =>
  import('@/features/academia/LessonPlanPage').then((m) => ({ default: m.LessonPlanPage })),
);
const LessonPage = lazy(() =>
  import('@/features/academia/LessonPage').then((m) => ({ default: m.LessonPage })),
);
const ArenaPage = lazy(() => import('@/features/arena/ArenaPage').then((m) => ({ default: m.ArenaPage })));
const AttemptPage = lazy(() =>
  import('@/features/arena/AttemptPage').then((m) => ({ default: m.AttemptPage })),
);
const ResultPage = lazy(() => import('@/features/arena/ResultPage').then((m) => ({ default: m.ResultPage })));
const SimuladosPage = lazy(() =>
  import('@/features/arena/SimuladosPage').then((m) => ({ default: m.SimuladosPage })),
);
const BestiaryPage = lazy(() =>
  import('@/features/arena/BestiaryPage').then((m) => ({ default: m.BestiaryPage })),
);
const ReviewsPage = lazy(() =>
  import('@/features/reviews/ReviewsPage').then((m) => ({ default: m.ReviewsPage })),
);
const TodayPage = lazy(() => import('@/features/today/TodayPage').then((m) => ({ default: m.TodayPage })));
const MissionsPage = lazy(() =>
  import('@/features/gamification/MissionsPage').then((m) => ({ default: m.MissionsPage })),
);
const AchievementsPage = lazy(() =>
  import('@/features/gamification/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const LibraryPage = lazy(() =>
  import('@/features/library/LibraryPage').then((m) => ({ default: m.LibraryPage })),
);
const IncidencePage = lazy(() =>
  import('@/features/bancas/IncidencePage').then((m) => ({ default: m.IncidencePage })),
);
const ProvasPage = lazy(() =>
  import('@/features/bancas/ProvasPage').then((m) => ({ default: m.ProvasPage })),
);
const BancasPage = lazy(() =>
  import('@/features/bancas/BancasPage').then((m) => ({ default: m.BancasPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const AdminPage = lazy(() => import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage })));
const SupportPage = lazy(() =>
  import('@/features/support/SupportPage').then((m) => ({ default: m.SupportPage })),
);
const TicketsPage = lazy(() =>
  import('@/features/support/TicketsPage').then((m) => ({ default: m.TicketsPage })),
);
const TicketPage = lazy(() =>
  import('@/features/support/TicketPage').then((m) => ({ default: m.TicketPage })),
);
const KnowledgePage = lazy(() =>
  import('@/features/support/KnowledgePage').then((m) => ({ default: m.KnowledgePage })),
);
const OperationsPage = lazy(() =>
  import('@/features/support/OperationsPage').then((m) => ({ default: m.OperationsPage })),
);
const LegalPage = lazy(() => import('@/features/legal/LegalPage').then((m) => ({ default: m.LegalPage })));

function Root() {
  return (
    <>
      <ScrollRestoration />
      <Suspense
        fallback={
          <div className="flex min-h-[50vh] items-center justify-center">
            <LoadingState />
          </div>
        }
      >
        <Outlet />
      </Suspense>
    </>
  );
}

/** Rotas (04_MAPA_DE_TELAS.md). /app/* exige sessão; módulos futuros caem na FuturePage. */
export const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: '/', element: <LandingPage /> },
      {
        path: '/login',
        element: (
          <RedirectIfAuthenticated>
            <LoginPage />
          </RedirectIfAuthenticated>
        ),
      },
      {
        path: '/cadastro',
        element: (
          <RedirectIfAuthenticated>
            <SignupPage />
          </RedirectIfAuthenticated>
        ),
      },
      { path: '/recuperar', element: <RecoverPage /> },
      { path: '/verificar', element: <VerifyPage /> },
      { path: '/termos', element: <LegalPage kind="termos" /> },
      { path: '/privacidade', element: <LegalPage kind="privacidade" /> },
      {
        path: '/idade',
        element: (
          <RequireAuth>
            <AgeGatePage />
          </RequireAuth>
        ),
      },
      { path: '/status', element: <StatusPage /> },
      { path: '/faq', element: <FaqPage /> },
      {
        path: '/onboarding',
        element: (
          <RequireAuth>
            <OnboardingPage />
          </RequireAuth>
        ),
      },
      {
        path: '/app',
        element: (
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'concursos', element: <ContestsPage /> },
          { path: 'concursos/novo', element: <NewContestPage /> },
          { path: 'salao', element: <TutorHallPage /> },
          { path: 'heroi', element: <HeroPage /> },
          { path: 'oraculo', element: <OraclePage /> },
          { path: 'editais', element: <EditaisPage /> },
          { path: 'editais/:id', element: <EditalReviewPage /> },
          { path: 'jornada', element: <JourneyPage /> },
          { path: 'heroi/habilidades', element: <SkillTreePage /> },
          { path: 'planejador', element: <PlannerPage /> },
          { path: 'desempenho', element: <ObservatoryPage /> },
          { path: 'hoje', element: <TodayPage /> },
          { path: 'missoes', element: <MissionsPage /> },
          { path: 'conquistas', element: <AchievementsPage /> },
          { path: 'bancas', element: <BancasPage /> },
          { path: 'bancas/provas', element: <ProvasPage /> },
          { path: 'bancas/incidencia', element: <IncidencePage /> },
          { path: 'academia', element: <AcademiaPage /> },
          { path: 'academia/forja', element: <ForgePage /> },
          { path: 'academia/aula/:lessonId/plano', element: <LessonPlanPage /> },
          { path: 'academia/aula/:lessonId', element: <LessonPage /> },
          { path: 'academia/:subjectId', element: <SubjectPage /> },
          { path: 'biblioteca', element: <LibraryPage /> },
          { path: 'questoes', element: <ArenaPage /> },
          { path: 'questoes/:attemptId', element: <AttemptPage /> },
          { path: 'questoes/:attemptId/resultado', element: <ResultPage /> },
          { path: 'simulados', element: <SimuladosPage /> },
          { path: 'erros', element: <BestiaryPage /> },
          { path: 'revisoes', element: <ReviewsPage /> },
          { path: 'configuracoes', element: <SettingsPage /> },
          { path: 'suporte', element: <SupportPage /> },
          { path: 'suporte/chamados', element: <TicketsPage /> },
          { path: 'suporte/chamados/:id', element: <TicketPage /> },
          { path: 'suporte/base', element: <KnowledgePage /> },
          { path: 'perfil', element: <Navigate to="/app/configuracoes" replace /> },
          ...FUTURE_ITEMS.map((i) => ({ path: i.to.replace('/app/', ''), element: <FuturePage /> })),
          { path: '*', element: <NotFoundPage inApp /> },
        ],
      },
      {
        path: '/admin',
        element: (
          <RequireAuth>
            <RequireAdmin>
              <AppShell />
            </RequireAdmin>
          </RequireAuth>
        ),
        children: [
          { index: true, element: <AdminPage /> },
          { path: 'operacoes', element: <OperationsPage /> },
          { path: 'operacoes/chamado/:id', element: <TicketPage staff /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
