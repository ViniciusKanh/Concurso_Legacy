import { Link, useLocation } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { HudScene, sceneForPath } from '@/components/pixel/HudScene';
import { XPBar } from '@/components/ui/Game';
import { Skeleton } from '@/components/ui/Feedback';
import { Tooltip } from '@/components/ui/Tooltip';
import scrollUrl from '@/assets/scenes/scroll.png';

/** Contador do cabeçalho. Sem valor = sistema ainda não implementado (não exibe número fictício). */
function Counter({ kind, value }: { kind: 'crystal' | 'coin'; value: number | null }) {
  const label = kind === 'coin' ? 'Moedas Legacy' : 'Cristais';
  return (
    <Tooltip
      content={
        value === null
          ? label
          : `${label}: ganhos com estudo real (aulas, avaliações, revisões e missões). Ainda não têm uso — a loja de itens cosméticos virá numa próxima versão. São virtuais, sem valor real, e nenhum estudo depende delas.`
      }
    >
      <span className="hud-chip" tabIndex={0}>
        <PixelIcon name={kind} size={24} />
        <span className="sr-only">{label} (ainda sem uso; loja cosmética em breve): </span>
        <span className="min-w-[2.5ch] text-right">
          {value === null ? '—' : value.toLocaleString('pt-BR')}
        </span>
      </span>
    </Tooltip>
  );
}

/** Cabeçalho de jogo (protótipos): cena pintada, retrato, nível e XP, contadores, atalhos e o lema. */
export function HeroHUD({
  hero,
  loading,
  onOpenMenu,
}: {
  hero: DashboardDto['hero'] | undefined;
  loading: boolean;
  onOpenMenu: () => void;
}) {
  const { pathname } = useLocation();
  const scene = sceneForPath(pathname);
  return (
    <header className="relative h-[84px] overflow-hidden border-b-4 border-outline sm:h-[116px]">
      {/* fundo: cor da borda esquerda da cena + cena ancorada à direita */}
      <div
        className="absolute inset-0"
        style={{
          background:
            scene === 'library'
              ? '#1a1530'
              : 'linear-gradient(180deg,#26306b 0%,#493f8c 30%,#8a4f96 50%,#df7f78 68%,#2c4a5a 72%,#183a2b 100%)',
        }}
        aria-hidden="true"
      />
      <HudScene
        scene={scene}
        avatar={hero?.avatar}
        className="decor absolute inset-y-0 right-0 h-full max-w-none"
      />
      <div
        className="absolute inset-y-0 left-0 w-[70%] bg-gradient-to-r from-night/85 via-night/40 to-transparent sm:w-[45%]"
        aria-hidden="true"
      />

      <div className="relative flex h-full items-center gap-2 px-2 sm:gap-3 sm:px-3">
        <button
          type="button"
          onClick={onOpenMenu}
          className="pixel-btn pixel-btn-ghost shrink-0 lg:hidden"
          aria-label="Abrir menu de navegação"
        >
          <PixelIcon name="menu" size={24} />
        </button>

        {/* bloco do jogador */}
        <div className="frame frame-sm frame-gold-night flex min-w-0 items-center gap-3 bg-night/90 sm:max-w-[460px] sm:flex-1">
          <Link
            to="/app/heroi"
            className="frame frame-sm frame-gold hidden shrink-0 p-0 sm:block"
            aria-label="Abrir Meu Herói"
          >
            <HeroPortrait
              avatar={hero?.avatar}
              display={hero?.avatarDisplay}
              photoVersion={hero?.photoUpdatedAt}
              size={76}
              spriteScale={1.9}
            />
          </Link>
          <div className="min-w-0 flex-1 py-0.5">
            {loading || !hero ? (
              <div className="flex flex-col gap-2" aria-busy="true">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
              </div>
            ) : (
              <>
                <p className="flex items-center gap-2 truncate font-display text-base font-bold text-parchment text-shadow-pixel sm:text-xl">
                  <span className="truncate">{hero.displayName}</span>
                  <PixelIcon name="shield" size={20} className="hidden shrink-0 sm:block" />
                </p>
                <p className="truncate font-display text-xs font-bold text-gold text-shadow-pixel sm:text-base">
                  Nível {hero.level} — {hero.title}
                </p>
                <XPBar
                  xp={hero.xp}
                  currentLevelXp={hero.currentLevelXp}
                  nextLevelXp={hero.nextLevelXp}
                  compact
                />
              </>
            )}
          </div>
        </div>

        <div className="ml-auto flex shrink-0 flex-col items-end gap-1.5 self-stretch py-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="hidden items-center gap-2 md:flex">
              <Counter kind="crystal" value={hero?.crystals ?? null} />
              <Counter kind="coin" value={hero?.coins ?? null} />
            </div>
            <Tooltip content="Central de notificações: disponível em versão futura">
              <button
                type="button"
                className="hud-btn"
                aria-disabled="true"
                aria-label="Notificações (indisponível nesta versão)"
                onClick={(e) => e.preventDefault()}
              >
                <PixelIcon name="bell" size={24} />
              </button>
            </Tooltip>
            <Link to="/app/configuracoes" className="hud-btn" aria-label="Configurações">
              <PixelIcon name="gear" size={24} />
            </Link>
          </div>
          <p
            className="decor pixelated relative mt-auto hidden h-[42px] w-[330px] items-center justify-center bg-no-repeat px-8 text-center font-display text-[0.92rem] leading-none font-bold whitespace-nowrap text-ink xl:flex"
            style={{ backgroundImage: `url(${scrollUrl})`, backgroundSize: '100% 100%' }}
          >
            Cada estudo constrói seu legado!
          </p>
        </div>
      </div>
    </header>
  );
}
