import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { Logo } from '@/components/brand/Logo';
import { useSession } from '@/lib/session';
import { ADMIN_ITEM, NAV } from './navigation';

/** Menu lateral temático. `collapsed` mostra apenas os ícones (desktop). */
export function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const session = useSession();
  const isAdmin = session.data?.user?.role === 'admin';
  // Item administrativo só aparece para admins; a proteção real está no servidor.
  const groups = NAV.map((g) =>
    g.label === 'Sistema' && isAdmin ? { ...g, items: [...g.items, ADMIN_ITEM] } : g,
  );
  return (
    <nav aria-label="Navegação principal" className="flex flex-col gap-3">
      {groups.map((group) => (
        <div key={group.label}>
          <p
            className={cn(
              'mb-1 px-2 font-display text-xs font-bold tracking-wider text-gold uppercase',
              collapsed && 'sr-only',
            )}
          >
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/app' || item.to === '/app/heroi'}
                  onClick={onNavigate}
                  title={
                    collapsed
                      ? `${item.label}${item.release ? ` (em breve · ${item.release})` : ''}`
                      : undefined
                  }
                  className={({ isActive }) =>
                    cn(
                      'group flex min-h-[44px] items-center gap-2 border-2 px-2 font-display text-[0.95rem] leading-tight transition-colors',
                      collapsed && 'justify-center px-0',
                      isActive
                        ? 'border-outline bg-gold text-ink shadow-[inset_0_-3px_0_var(--color-gold-dark),2px_2px_0_var(--color-outline)]'
                        : 'border-transparent text-parchment hover:border-surface-3 hover:bg-surface-2',
                      item.release && !isActive && 'text-parchment/75',
                    )
                  }
                >
                  <PixelIcon name={item.icon} size={24} />
                  <span className={cn('flex-1', collapsed && 'sr-only')}>{item.label}</span>
                  {item.release ? (
                    <span
                      className={cn(
                        'flex items-center gap-0.5 font-body text-[0.65rem] font-bold opacity-80',
                        collapsed && 'sr-only',
                      )}
                      aria-label={`em breve, ${item.release}`}
                    >
                      <PixelIcon name="lock" size={12} />
                      {item.release}
                    </span>
                  ) : null}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({
  collapsed,
  onToggle,
  onLogout,
  loggingOut,
}: {
  collapsed: boolean;
  onToggle: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}) {
  return (
    <aside
      className={cn(
        'stone-bg sticky top-0 hidden h-[100dvh] shrink-0 flex-col border-r-4 border-outline lg:flex',
        collapsed ? 'w-[84px]' : 'w-[256px]',
      )}
      aria-label="Menu lateral"
    >
      <div className="flex flex-col items-center gap-1 border-b-4 border-outline bg-night/70 px-2 py-3">
        <NavLink to="/app" aria-label="Concurso Legacy — Central da Jornada">
          <Logo variant="brasao" decorative className={collapsed ? 'w-12' : 'w-[104px]'} />
        </NavLink>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3 [scrollbar-width:thin]">
        <SidebarNav collapsed={collapsed} />
      </div>
      <div className="decor relative h-16 shrink-0 border-t-4 border-outline bg-night/80" aria-hidden="true">
        <div className="absolute inset-x-0 bottom-0 flex justify-center gap-6 pb-1">
          <PixelIcon name="flag" size={32} className="anim-float" />
          {!collapsed ? <PixelIcon name="castle" size={40} /> : null}
          {!collapsed ? <PixelIcon name="flag" size={32} className="anim-float" /> : null}
        </div>
      </div>
      <button
        type="button"
        onClick={onLogout}
        disabled={loggingOut}
        className="flex min-h-[44px] items-center justify-center gap-2 border-t-2 border-outline bg-surface text-sm font-semibold hover:bg-ruby-dark disabled:opacity-60"
        aria-label="Sair da conta"
        title={collapsed ? 'Sair' : undefined}
      >
        <PixelIcon name="door" size={20} />
        {!collapsed ? (loggingOut ? 'Saindo…' : 'Sair') : null}
      </button>
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-[44px] items-center justify-center gap-2 border-t-2 border-outline bg-surface text-sm font-semibold hover:bg-surface-2"
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
      >
        <PixelIcon name={collapsed ? 'arrowright' : 'arrowleft'} size={20} />
        {!collapsed ? 'Recolher menu' : null}
      </button>
    </aside>
  );
}
