import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { Skeleton } from '@/components/ui/Feedback';
import { Tooltip } from '@/components/ui/Tooltip';
import { useMissions } from '@/lib/academia';
import { useAiReadiness } from '@/lib/platform';
import { cn } from '@/lib/cn';
import { ThemeToggle } from './ThemeToggle';

/** Contador do cabeçalho com o atalho "+" (ganhar mais = cumprir missões). Sem valor = não exibe número fictício. */
function Counter({ kind, value }: { kind: 'crystal' | 'coin'; value: number | null }) {
  const label = kind === 'coin' ? 'Moedas Legacy' : 'Cristais';
  return (
    <span className="hud-chip gap-2 pr-1">
      <Tooltip
        content={`${label}: ganhos com estudo real (aulas, avaliações, revisões e missões). Ainda não têm uso — a loja de itens cosméticos virá numa próxima versão. São virtuais, sem valor real, e nenhum estudo depende delas.`}
      >
        <span className="flex items-center gap-2" tabIndex={0}>
          <PixelIcon name={kind} size={24} />
          <span className="sr-only">{label} (ainda sem uso; loja cosmética em breve): </span>
          <span className="min-w-[2.5ch] text-right font-display text-lg">
            {value === null ? '—' : value.toLocaleString('pt-BR')}
          </span>
        </span>
      </Tooltip>
      <Link
        to="/app/missoes"
        aria-label={`Ganhar ${kind === 'coin' ? 'moedas' : 'cristais'}: ver missões`}
        title="Ganhe mais cumprindo missões"
        className="flex h-7 w-7 items-center justify-center border-2 border-outline bg-emerald font-display text-xl leading-none font-bold text-white shadow-[inset_0_-3px_0_var(--color-emerald-dark)] hover:brightness-110"
      >
        +
      </Link>
    </span>
  );
}

interface Notice {
  key: string;
  icon: IconName;
  text: string;
  to: string;
}

/** Sino de avisos: pendências reais do dia (revisões, missões para resgatar, monstros, configuração da IA). */
function NoticesBell({ hero, campaign }: { hero: boolean; campaign: DashboardDto['campaign'] | undefined }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const missions = useMissions();
  const ai = useAiReadiness(hero);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const notices: Notice[] = [];
  if (ai.data?.emailVerificationPending)
    notices.push({
      key: 'email',
      icon: 'bell',
      text: 'Confirme seu e-mail para liberar a IA',
      to: '/app/configuracoes?aba=ia',
    });
  if (ai.data && !ai.data.hasGeminiKey)
    notices.push({
      key: 'key',
      icon: 'wizard',
      text: 'Cadastre sua chave gratuita da Gemini',
      to: '/app/configuracoes?aba=ia',
    });
  const claimable = (missions.data?.daily ?? []).filter((m) => m.done && !m.claimed).length;
  if (claimable)
    notices.push({
      key: 'missions',
      icon: 'chest',
      text: `${claimable} recompensa(s) de missão para resgatar`,
      to: '/app/missoes',
    });
  if (campaign?.flashcardsDue)
    notices.push({
      key: 'reviews',
      icon: 'cycle',
      text: `${campaign.flashcardsDue} revisão(ões) para hoje`,
      to: '/app/revisoes',
    });
  if (campaign?.monsters)
    notices.push({
      key: 'monsters',
      icon: 'slime',
      text: `${campaign.monsters} monstro(s) no Bestiário`,
      to: '/app/erros',
    });
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="hud-btn relative"
        aria-label={`Avisos: ${notices.length} pendência(s)`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
      >
        <PixelIcon name="bell" size={26} />
        {notices.length ? (
          <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-outline bg-ruby px-1 text-[0.7rem] leading-none font-bold text-white">
            {notices.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="frame frame-sm frame-gold-night absolute top-full right-0 z-50 mt-2 w-[300px] text-parchment">
          <p className="mb-1 font-display font-bold text-gold">Avisos do reino</p>
          {notices.length ? (
            <ul className="flex flex-col">
              {notices.map((n) => (
                <li key={n.key}>
                  <Link
                    to={n.to}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2 border-b border-gold-dark/40 px-1 py-1.5 text-sm hover:bg-surface-2"
                  >
                    <PixelIcon name={n.icon} size={22} /> {n.text}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nada pendente por enquanto. Bom estudo!</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Cabeçalho de jogo (protótipo da Central): retrato, nome e nível, XP central, moedas, cristais, avisos e ajustes. */
export function HeroHUD({
  hero,
  campaign,
  loading,
  onOpenMenu,
}: {
  hero: DashboardDto['hero'] | undefined;
  campaign?: DashboardDto['campaign'];
  loading: boolean;
  onOpenMenu: () => void;
}) {
  const within = hero ? hero.xp - hero.currentLevelXp : 0;
  const span = hero ? hero.nextLevelXp - hero.currentLevelXp : 1;
  const pct = span > 0 ? Math.min(100, (within / span) * 100) : 0;
  return (
    <header className="hud-bar relative border-b-4 border-gold-dark bg-[linear-gradient(180deg,#232a4a_0%,#171a2c_100%)] shadow-[0_3px_0_var(--color-outline)]">
      <div className="flex h-[76px] items-center gap-2 px-2 sm:gap-4 sm:px-4">
        <button
          type="button"
          onClick={onOpenMenu}
          className="pixel-btn pixel-btn-ghost shrink-0 lg:hidden"
          aria-label="Abrir menu de navegação"
        >
          <PixelIcon name="menu" size={24} />
        </button>
        <Link
          to="/app/heroi"
          className="frame frame-sm frame-gold hidden shrink-0 p-0 sm:block"
          aria-label="Abrir Meu Herói"
        >
          <HeroPortrait
            avatar={hero?.avatar}
            display={hero?.avatarDisplay}
            photoVersion={hero?.photoUpdatedAt}
            size={56}
            spriteScale={1.4}
          />
        </Link>
        <div className="min-w-0 shrink">
          {loading || !hero ? (
            <div className="flex flex-col gap-2" aria-busy="true">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-4 w-48" />
            </div>
          ) : (
            <>
              <p className="truncate font-display text-base font-bold text-parchment text-shadow-pixel sm:text-xl">
                {hero.displayName}
              </p>
              <p className="truncate text-xs font-semibold text-parchment/90 sm:text-sm">
                Nível {hero.level} • {hero.title}
              </p>
            </>
          )}
        </div>
        {hero ? (
          <div className="hidden min-w-[180px] flex-1 flex-col items-center md:flex lg:max-w-[460px]">
            <span className="font-display text-sm font-bold text-parchment text-shadow-pixel">
              XP {hero.xp.toLocaleString('pt-BR')} / {hero.nextLevelXp.toLocaleString('pt-BR')}
            </span>
            <div
              className="h-4 w-full rounded-full border-2 border-gold-dark bg-night p-[2px]"
              role="progressbar"
              aria-label="Experiência no nível atual"
              aria-valuemin={0}
              aria-valuemax={span}
              aria-valuenow={within}
            >
              <span className="block h-full rounded-full bg-emerald" style={{ width: `${pct}%` }} />
            </div>
          </div>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <div className="hidden items-center gap-2 md:flex">
            <Counter kind="coin" value={hero?.coins ?? null} />
            <Counter kind="crystal" value={hero?.crystals ?? null} />
          </div>
          <NoticesBell hero={!!hero} campaign={campaign} />
          <ThemeToggle />
          <Link to="/app/configuracoes" className="hud-btn" aria-label="Configurações">
            <PixelIcon name="gear" size={26} />
          </Link>
        </div>
      </div>
      <span aria-hidden="true" className={cn('absolute inset-x-0 -bottom-[7px] h-[3px] bg-gold/40')} />
    </header>
  );
}
