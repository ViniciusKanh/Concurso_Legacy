import { Suspense, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { cn } from '@/lib/cn';
import { useDashboard, useLogout, useProfile, useSession } from '@/lib/session';
import { usePublicInfo } from '@/lib/platform';
import { MaintenanceScreen, ShellBanners } from './ShellBanners';
import { usePreferencesEffect } from '@/lib/preferences';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { Drawer } from '@/components/ui/Overlay';
import { PixelButton } from '@/components/ui/Button';
import { LoadingState, useToast } from '@/components/ui/Feedback';
import { Sidebar, SidebarNav } from './Sidebar';
import { ContestSwitcher } from './ContestSwitcher';
import { HeroHUD } from './HeroHUD';

const COLLAPSE_KEY = 'cl.sidebar.collapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

const MOBILE_TABS: Array<{ to: string; label: string; icon: IconName; end?: boolean }> = [
  { to: '/app', label: 'Central', icon: 'castle', end: true },
  { to: '/app/concursos', label: 'Atlas', icon: 'atlas' },
  { to: '/app/heroi', label: 'Herói', icon: 'helmet', end: true },
  { to: '/app/configuracoes', label: 'Ajustes', icon: 'gear' },
];

/** Estrutura das páginas autenticadas: sidebar, HUD, conteúdo e navegação móvel. */
export function AppShell() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawer, setDrawer] = useState(false);
  const dashboard = useDashboard();
  const profile = useProfile();
  const logout = useLogout();
  const navigate = useNavigate();
  const toast = useToast();
  const info = usePublicInfo();
  const session = useSession();
  usePreferencesEffect(session.data?.user?.id, profile.data?.preferences);

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      } catch {
        // preferência visual apenas; falha silenciosa é aceitável
      }
      return !c;
    });

  const doLogout = () =>
    logout.mutate(undefined, {
      onSuccess: () => navigate('/login', { replace: true }),
      onError: () => toast.push('error', 'Não foi possível encerrar a sessão. Tente novamente.'),
    });

  if (info.data?.maintenance && session.data?.user && session.data.user.role !== 'admin')
    return <MaintenanceScreen message={info.data.maintenanceMessage} />;

  return (
    <div className="wall-bg flex min-h-[100dvh]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:bg-gold focus:px-3 focus:py-2 focus:text-ink"
      >
        Pular para o conteúdo
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} onLogout={doLogout} loggingOut={logout.isPending} />
      <div className="flex min-w-0 flex-1 flex-col">
        <HeroHUD
          hero={dashboard.data?.hero}
          campaign={dashboard.data?.campaign}
          loading={dashboard.isLoading}
          onOpenMenu={() => setDrawer(true)}
        />
        <main
          id="conteudo"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1480px] flex-1 px-3 pt-4 pb-24 sm:px-5 lg:pb-8"
        >
          <ShellBanners />
          <Suspense fallback={<LoadingState />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <Drawer open={drawer} onClose={() => setDrawer(false)} title="Menu do Reino">
        <div className="mb-3">
          <ContestSwitcher onSwitched={() => setDrawer(false)} />
        </div>
        <SidebarNav onNavigate={() => setDrawer(false)} />
        <PixelButton
          variant="danger"
          icon="door"
          full
          className="mt-4"
          onClick={doLogout}
          loading={logout.isPending}
        >
          Sair
        </PixelButton>
      </Drawer>

      <nav
        aria-label="Navegação rápida"
        className="stone-bg fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t-4 border-outline lg:hidden"
      >
        {MOBILE_TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn(
                'flex min-h-[56px] flex-col items-center justify-center gap-0.5 font-display text-xs',
                isActive ? 'bg-gold text-ink' : 'text-parchment',
              )
            }
          >
            <PixelIcon name={t.icon} size={24} />
            {t.label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 font-display text-xs text-parchment"
        >
          <PixelIcon name="menu" size={24} />
          Menu
        </button>
      </nav>
    </div>
  );
}
