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
const HeroPage = lazy(() => import('@/features/hero/HeroPage').then((m) => ({ default: m.HeroPage })));
const OraclePage = lazy(() =>
  import('@/features/oracle/OraclePage').then((m) => ({ default: m.OraclePage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const AdminPage = lazy(() => import('@/features/admin/AdminPage').then((m) => ({ default: m.AdminPage })));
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
          { path: 'heroi', element: <HeroPage /> },
          { path: 'oraculo', element: <OraclePage /> },
          { path: 'configuracoes', element: <SettingsPage /> },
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
        children: [{ index: true, element: <AdminPage /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
