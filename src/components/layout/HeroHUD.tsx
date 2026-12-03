import { Link } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { HudScene } from '@/components/pixel/HudScene';
import { CurrencyDisplay, XPBar } from '@/components/ui/Game';
import { Skeleton } from '@/components/ui/Feedback';
import { Tooltip } from '@/components/ui/Tooltip';

/** Cabeçalho de jogo: retrato, nível, título, XP, moedas/cristais, atalhos e cenário com o herói. */
export function HeroHUD({ hero, loading, onOpenMenu }: { hero: DashboardDto['hero'] | undefined; loading: boolean; onOpenMenu: () => void }) {
  return (
    <header className="relative h-[92px] overflow-hidden border-b-4 border-outline bg-night sm:h-[112px]">
      <div className="decor absolute inset-0 bg-gradient-to-r from-night via-[#1d2350] to-[#3d63ad]" aria-hidden="true" />
      <HudScene avatar={hero?.avatar} className="decor absolute inset-y-0 right-0 h-full w-auto max-w-none" />
      <div className="absolute inset-y-0 left-0 w-full bg-gradient-to-r from-night from-30% via-night/80 via-50% to-transparent to-75%" aria-hidden="true" />
      <div className="relative flex h-full items-center gap-3 px-3 sm:px-4">
        <button type="button" onClick={onOpenMenu} className="pixel-btn pixel-btn-ghost lg:hidden" aria-label="Abrir menu de navegação">
          <PixelIcon name="menu" size={24} />
        </button>
        <Link to="/app/heroi" className="frame frame-sm frame-gold hidden shrink-0 bg-surface sm:block" aria-label="Meu Herói">
          <HeroPortrait avatar={hero?.avatar} display={hero?.avatarDisplay} photoVersion={hero?.photoUpdatedAt} size={72} spriteScale={1.75} />
        </Link>
        <div className="min-w-0 flex-1 sm:max-w-[400px]">
          {loading || !hero ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
          ) : (
            <>
              <p className="truncate font-display text-lg font-bold text-parchment text-shadow-pixel sm:text-2xl">{hero.displayName}</p>
              <p className="mb-1 truncate font-display text-sm font-bold text-gold text-shadow-pixel sm:text-base">
                Nível {hero.level} — {hero.title}
              </p>
              <XPBar xp={hero.xp} currentLevelXp={hero.currentLevelXp} nextLevelXp={hero.nextLevelXp} compact />
            </>
          )}
        </div>
        <div className="ml-auto flex flex-col items-end gap-2 self-stretch py-2">
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 md:flex">
              <CurrencyDisplay kind="crystal" value={hero?.crystals ?? null} />
              <CurrencyDisplay kind="coin" value={hero?.coins ?? null} />
            </div>
            <Tooltip content="Central de notificações: disponível em versão futura">
              <button type="button" className="pixel-btn pixel-btn-ghost" aria-disabled="true" aria-label="Notificações (indisponível nesta versão)" onClick={(e) => e.preventDefault()}>
                <PixelIcon name="bell" size={24} />
              </button>
            </Tooltip>
            <Link to="/app/configuracoes" className="pixel-btn pixel-btn-ghost" aria-label="Configurações">
              <PixelIcon name="gear" size={24} />
            </Link>
          </div>
          <p
            className="decor mt-auto hidden bg-parchment px-5 py-0.5 text-center font-display text-sm font-bold text-ink shadow-[3px_3px_0_var(--color-outline)] xl:block"
            style={{ clipPath: 'polygon(6px 0, calc(100% - 6px) 0, 100% 50%, calc(100% - 6px) 100%, 6px 100%, 0 50%)' }}
          >
            Cada estudo constrói seu legado!
          </p>
        </div>
      </div>
    </header>
  );
}
