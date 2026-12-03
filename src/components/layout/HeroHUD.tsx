import { Link } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelScene } from '@/components/pixel/PixelScene';
import { CurrencyDisplay, LevelBadge, XPBar } from '@/components/ui/Game';
import { Skeleton } from '@/components/ui/Feedback';
import { Tooltip } from '@/components/ui/Tooltip';
import type { AvatarConfig } from '@shared/schemas/profile';

/** Cabeçalho de jogo: retrato, nível, título, XP, moedas/cristais e atalhos. */
export function HeroHUD({
  hero,
  loading,
  onOpenMenu,
}: {
  hero: DashboardDto['hero'] | undefined;
  loading: boolean;
  onOpenMenu: () => void;
}) {
  return (
    <header className="relative overflow-hidden border-b-4 border-outline bg-night">
      <PixelScene
        align="xMaxYMid slice"
        className="decor absolute inset-y-0 right-0 h-full w-full sm:w-[70%]"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-night from-30% via-night/80 via-55% to-transparent"
        aria-hidden="true"
      />
      <div className="relative flex items-center gap-3 px-3 py-2 sm:px-4 sm:py-3">
        <button
          type="button"
          onClick={onOpenMenu}
          className="pixel-btn pixel-btn-ghost lg:hidden"
          aria-label="Abrir menu de navegação"
        >
          <PixelIcon name="menu" size={24} />
        </button>
        <Link
          to="/app/heroi"
          className="frame frame-sm frame-gold hidden shrink-0 bg-surface sm:block"
          aria-label="Meu Herói"
        >
          <div className="flex h-[64px] w-[56px] items-end justify-center overflow-hidden bg-surface-2">
            <HeroSprite avatar={(hero?.avatar as AvatarConfig | null) ?? null} scale={2.5} />
          </div>
        </Link>
        <div className="min-w-0 flex-1 sm:max-w-[420px]">
          {loading || !hero ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
          ) : (
            <>
              <p className="truncate font-display text-lg font-bold text-parchment text-shadow-pixel sm:text-xl">
                {hero.displayName}
              </p>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <LevelBadge level={hero.level} />
                <span className="truncate font-display text-sm text-gold">{hero.title}</span>
              </div>
              <XPBar
                xp={hero.xp}
                currentLevelXp={hero.currentLevelXp}
                nextLevelXp={hero.nextLevelXp}
                compact
              />
            </>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 md:flex">
            <CurrencyDisplay kind="coin" value={hero?.coins ?? null} />
            <CurrencyDisplay kind="crystal" value={hero?.crystals ?? null} />
          </div>
          <Tooltip content="Central de notificações: disponível em versão futura">
            <button
              type="button"
              className="pixel-btn pixel-btn-ghost"
              aria-disabled="true"
              aria-label="Notificações (indisponível nesta versão)"
              onClick={(e) => e.preventDefault()}
            >
              <PixelIcon name="bell" size={24} />
            </button>
          </Tooltip>
          <Link to="/app/configuracoes" className="pixel-btn pixel-btn-ghost" aria-label="Configurações">
            <PixelIcon name="gear" size={24} />
          </Link>
        </div>
      </div>
    </header>
  );
}
