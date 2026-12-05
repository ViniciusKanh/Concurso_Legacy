import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { Logo } from '@/components/brand/Logo';
import { useSession } from '@/lib/session';
import bannersUrl from '@/assets/scenes/banners.png';
import { ADMIN_ITEM, NAV, STAFF_GROUP } from './navigation';
import { ContestSwitcher } from './ContestSwitcher';

/** Menu temático (protótipos): grupos com filete dourado, itens separados, ativo em barra dourada. */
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
  const groups = NAV.flatMap((g) =>
    g.label === 'Sistema' && isAdmin ? [STAFF_GROUP, { ...g, items: [...g.items, ADMIN_ITEM] }] : [g],
  );
  return (
    <nav aria-label="Navegação principal" className="flex flex-col gap-2.5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className={cn('side-heading mb-0.5 px-1', collapsed && 'sr-only')}>{group.label}</p>
          <ul className="flex flex-col">
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={['/app', '/app/heroi', '/app/suporte', '/admin'].includes(item.to)}
                  onClick={onNavigate}
                  title={
                    collapsed
                      ? `${item.label}${item.release ? ` (em breve · ${item.release})` : ''}`
                      : undefined
                  }
                  className={cn(
                    'side-link',
                    collapsed && 'justify-center px-0',
                    item.sub && !collapsed && 'min-h-[36px] pl-6 text-[0.88rem]',
                    item.release && 'text-parchment/70',
                  )}
                >
                  {item.sub && !collapsed ? (
                    <span aria-hidden="true" className="text-gold">
                      →
                    </span>
                  ) : (
                    <PixelIcon name={item.icon} size={24} />
                  )}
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
        'stone-bg sticky top-0 hidden h-[100dvh] shrink-0 flex-col gap-2 border-r-4 border-outline p-2 lg:flex',
        collapsed ? 'w-[84px]' : 'w-[264px]',
      )}
      aria-label="Menu lateral"
    >
      <div className="flex justify-center pt-1">
        <NavLink
          to="/app"
          aria-label="Concurso Legacy — Central da Jornada"
          className="drop-shadow-[3px_3px_0_rgb(27_21_48_/_0.8)]"
        >
          <Logo variant="brasao" decorative className={collapsed ? 'w-12' : 'w-[132px]'} />
        </NavLink>
      </div>
      <ContestSwitcher collapsed={collapsed} />
      <div className="side-panel min-h-0 flex-1 overflow-y-auto px-2 py-2.5 [scrollbar-width:thin]">
        <SidebarNav collapsed={collapsed} />
      </div>
      {!collapsed ? (
        <img
          src={bannersUrl}
          alt=""
          aria-hidden="true"
          className="decor theme-reino-only pixelated mx-auto -mb-1 h-[72px] w-auto shrink-0"
          draggable={false}
        />
      ) : null}
      <div className={cn('grid gap-1.5', collapsed ? 'grid-cols-1' : 'grid-cols-2')}>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="hud-btn w-auto px-2 text-sm hover:bg-ruby-dark disabled:opacity-60"
          aria-label="Sair da conta"
          title={collapsed ? 'Sair' : undefined}
        >
          <PixelIcon name="door" size={20} />
          {!collapsed ? (loggingOut ? 'Saindo…' : 'Sair') : null}
        </button>
        <button
          type="button"
          onClick={onToggle}
          className="hud-btn w-auto px-2 text-sm"
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        >
          <PixelIcon name={collapsed ? 'arrowright' : 'arrowleft'} size={20} />
          {!collapsed ? 'Recolher' : null}
        </button>
      </div>
    </aside>
  );
}
