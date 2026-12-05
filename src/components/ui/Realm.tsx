/**
 * Peças do "Reino" (UI Kit v0.6): faixa de abertura com cena, abas grandes, cartão do concurso ativo,
 * selos de status, cartões KPI do kit e cabeçalho de seção em fita roxa. Usadas no Planejador, Academia,
 * Forja e Biblioteca. Só exibem dados recebidos por props (nada fictício).
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { useDashboard } from '@/lib/session';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { useScene } from '@/lib/themeAssets';

/** Faixa de abertura: cena à esquerda, título em fita central e um slot à direita. */
export function RealmBanner({
  icon,
  title,
  subtitle,
  scene = 'landscape',
  right,
  wizard = false,
}: {
  icon: IconName;
  title: string;
  subtitle?: ReactNode;
  scene?: 'landscape' | 'study';
  right?: ReactNode;
  wizard?: boolean;
}) {
  const bg = useScene(scene);
  return (
    <header className="frame frame-gold-night relative mb-3 overflow-hidden p-0 text-parchment">
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 w-[34%] bg-cover ${bg.pixel ? 'opacity-90' : 'opacity-55'}`}
        style={{
          backgroundImage: `url(${bg.url})`,
          backgroundPosition: !bg.pixel ? '30% 60%' : scene === 'landscape' ? '32% 50%' : '20% 60%',
          imageRendering: bg.rendering,
          maskImage: 'linear-gradient(90deg, #000 55%, transparent)',
          WebkitMaskImage: 'linear-gradient(90deg, #000 55%, transparent)',
        }}
      />
      {wizard ? (
        <OracleSprite
          scale={2}
          className="absolute bottom-1 left-[12%] hidden drop-shadow-[2px_2px_0_#000] md:block"
        />
      ) : null}
      <div className="relative flex flex-col items-center gap-3 px-3 py-3 lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col items-center text-center lg:pl-[16%]">
          <span className="theme-inv-only dossier-kicker">Dossiê de estudos · arquivo do candidato</span>
          <div
            className="banner-ribbon inline-flex items-center gap-3 border-[3px] border-gold bg-purple-deep px-6 py-1.5 shadow-[0_3px_0_var(--color-outline),inset_0_-4px_0_rgb(0_0_0_/_0.25)]"
            style={{
              clipPath:
                'polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%)',
            }}
          >
            <PixelIcon name={icon} size={38} />
            <h1 className="font-display text-2xl leading-tight font-bold text-gold text-shadow-pixel xl:text-[2rem]">
              {title}
            </h1>
          </div>
          {subtitle ? <p className="mt-1.5 max-w-3xl text-sm sm:text-base">{subtitle}</p> : null}
        </div>
        {right ? <div className="w-full shrink-0 lg:w-auto">{right}</div> : null}
      </div>
    </header>
  );
}

/** Cartão "Concurso ativo" (dados do concurso principal; sem logos de terceiros). */
export function ActiveContestCard({ compact }: { compact?: boolean }) {
  const d = useDashboard();
  const c = d.data?.primaryContest;
  return (
    <Link
      to="/app/concursos"
      className="contest-card relative flex min-w-[260px] items-center gap-3 border-[3px] border-gold-dark bg-parchment py-2 pr-12 pl-3 text-ink shadow-[3px_3px_0_var(--color-outline)] hover:brightness-105"
    >
      <PixelIcon name="target" size={compact ? 30 : 38} />
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-ink-soft">Concurso ativo:</span>
        <span className="block truncate font-display text-lg leading-tight font-bold">
          {d.isLoading ? 'Carregando…' : (c?.agency ?? 'Nenhum concurso definido')}
        </span>
        {c ? <span className="block truncate text-sm">{c.positionName}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className="contest-ribbon absolute top-0 right-2 flex h-16 w-9 items-start justify-center bg-gold pt-1.5"
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)' }}
      >
        <PixelIcon name="crown" size={22} />
      </span>
    </Link>
  );
}

/** Abas grandes do kit (botões ou links), com a ativa em ouro. */
export function RealmTabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: Array<{ id: T; label: string; icon: IconName; to?: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const cls = (on: boolean) =>
    cn(
      'realm-tab flex min-h-[48px] items-center justify-center gap-2 border-[3px] border-outline px-3 font-display text-base font-bold sm:text-lg',
      on
        ? 'realm-tab-on bg-gold text-ink shadow-[inset_0_-4px_0_var(--color-gold-dark)]'
        : 'bg-surface-2 text-parchment shadow-[inset_0_0_0_2px_var(--color-gold-dark)] hover:bg-surface-3',
    );
  return (
    <nav aria-label={label} className="mb-3 grid grid-cols-2 gap-2 lg:auto-cols-fr lg:grid-flow-col">
      {items.map((it) =>
        it.to ? (
          <Link key={it.id} to={it.to} className={cls(false)}>
            <PixelIcon name={it.icon} size={26} /> {it.label}
          </Link>
        ) : (
          <button
            key={it.id}
            type="button"
            aria-pressed={value === it.id}
            onClick={() => onChange(it.id)}
            className={cls(value === it.id)}
          >
            <PixelIcon name={it.icon} size={26} /> {it.label}
          </button>
        ),
      )}
    </nav>
  );
}

export type ChipTone = 'done' | 'progress' | 'waiting' | 'optional' | 'processing' | 'late' | 'scheduled';
const CHIP: Record<ChipTone, string> = {
  done: 'bg-emerald-dark text-parchment',
  progress: 'bg-blue-dark text-parchment',
  waiting: 'bg-surface-3 text-parchment',
  optional: 'bg-blue text-ink',
  processing: 'bg-gold text-ink',
  late: 'bg-ruby text-parchment',
  scheduled: 'bg-violet text-ink',
};
const CHIP_ICON: Record<ChipTone, string> = {
  done: '✓',
  progress: '▶',
  waiting: '⧗',
  optional: '⚙',
  processing: '◌',
  late: '!',
  scheduled: '▦',
};

/** Selo de status (Concluído, Em andamento, Aguardando, Opcional, Processando, Atrasado, Agendado). */
export function StatusChip({
  tone,
  children,
  className,
}: {
  tone: ChipTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center gap-1 rounded-sm border-2 border-outline px-2 py-0.5 text-xs font-bold whitespace-nowrap shadow-[inset_0_-2px_0_rgb(0_0_0_/_0.2)]',
        CHIP[tone],
        className,
      )}
    >
      <span aria-hidden="true">{CHIP_ICON[tone]}</span>
      {children}
    </span>
  );
}

/** Cartão KPI do kit: rótulo em pergaminho e valor em bloco colorido. */
export function KitKpi({
  icon,
  label,
  value,
  tone = 'violet',
  title,
}: {
  icon: IconName;
  label: string;
  value: ReactNode;
  tone?: 'violet' | 'green' | 'blue' | 'gold';
  title?: string;
}) {
  return (
    <div
      title={title}
      className="flex min-w-0 flex-col gap-1.5 border-[3px] border-gold-dark bg-parchment p-1.5 text-ink shadow-[2px_2px_0_var(--color-outline)]"
    >
      <p className="flex items-center gap-1.5 text-xs leading-tight font-bold">
        <PixelIcon name={icon} size={24} className="shrink-0" />
        {label}
      </p>
      <p
        className={cn(
          'border-2 border-outline px-0.5 py-1 text-center font-display text-lg leading-tight font-bold whitespace-nowrap text-parchment text-shadow-pixel shadow-[inset_0_-3px_0_rgb(0_0_0_/_0.25)]',
          tone === 'violet' && 'bg-violet-dark',
          tone === 'green' && 'bg-emerald-dark',
          tone === 'blue' && 'bg-blue-dark',
          tone === 'gold' && 'bg-gold-dark',
        )}
      >
        {value}
      </p>
    </div>
  );
}

/** Painel do kit com cabeçalho em fita roxa (ou pergaminho) e corpo em pergaminho/noite. */
export function KitPanel({
  icon,
  title,
  extra,
  body = 'parchment',
  children,
  className,
}: {
  icon: IconName;
  title: ReactNode;
  extra?: ReactNode;
  body?: 'parchment' | 'night';
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col border-[3px] border-gold shadow-[0_0_0_2px_var(--color-outline),3px_3px_0_2px_var(--color-outline)]',
        body === 'parchment' ? 'bg-parchment text-ink' : 'bg-night-deep text-parchment',
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b-[3px] border-gold-dark bg-purple-deep px-2 py-1 text-parchment">
        <PixelIcon name={icon} size={24} />
        <h2 className="min-w-0 flex-1 font-display text-base leading-tight font-bold text-shadow-pixel">
          {title}
        </h2>
        {extra ? <div className="flex items-center gap-1.5">{extra}</div> : null}
      </div>
      <div className="min-h-0 flex-1 p-2.5">{children}</div>
    </section>
  );
}

/** Barra de progresso do kit (cores por faixa) com porcentagem. */
export function KitBar({ value, label }: { value: number | null; label?: string }) {
  const v = value === null ? 0 : Math.max(0, Math.min(1, value));
  const color = value === null ? 'bg-surface-3' : v >= 0.6 ? 'bg-emerald' : v >= 0.3 ? 'bg-gold' : 'bg-ruby';
  return (
    <span className="flex items-center gap-2">
      <span
        className="relative h-3 flex-1 rounded-full border-2 border-outline bg-[#e6dccb]"
        role="img"
        aria-label={`${label ?? 'Progresso'}: ${value === null ? 'sem dados' : `${Math.round(v * 100)}%`}`}
      >
        <span
          className={cn('absolute inset-y-0 left-0 rounded-full', color)}
          style={{ width: `${v * 100}%` }}
        />
      </span>
      <span className="w-10 text-right text-xs font-bold">
        {value === null ? '—' : `${Math.round(v * 100)}%`}
      </span>
    </span>
  );
}

/** Barra segmentada (etapas). */
export function StepBar({ done, total }: { done: number; total: number }) {
  return (
    <span
      className="flex min-w-[160px] flex-1 basis-full gap-1 sm:basis-auto"
      role="img"
      aria-label={`${done} de ${total} etapas`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn('h-5 flex-1 border-2 border-outline', i < done ? 'bg-emerald' : 'bg-surface-3')}
        />
      ))}
    </span>
  );
}

/** Barra de ações do rodapé (botões grandes). */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col">
      {children}
    </div>
  );
}
