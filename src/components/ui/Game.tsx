import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

type Tone = 'emerald' | 'blue' | 'violet' | 'gold' | 'ruby';
const BAR: Record<Tone, string> = {
  emerald: 'bg-emerald',
  blue: 'bg-blue',
  violet: 'bg-violet',
  gold: 'bg-gold',
  ruby: 'bg-ruby',
};

export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'emerald',
  showValue = true,
  valueText,
  className,
}: {
  value: number;
  max?: number;
  label: string;
  tone?: Tone;
  showValue?: boolean;
  valueText?: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={className}>
      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
        <span>{label}</span>
        {showValue ? (
          <span className="font-display font-bold">{valueText ?? `${Math.round(pct)}%`}</span>
        ) : null}
      </div>
      <div
        className="pixel-bar"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
      >
        <span className={BAR[tone]} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function XPBar({
  xp,
  currentLevelXp,
  nextLevelXp,
  compact,
}: {
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  compact?: boolean;
}) {
  const within = xp - currentLevelXp;
  const span = nextLevelXp - currentLevelXp;
  const text = `${xp.toLocaleString('pt-BR')} / ${nextLevelXp.toLocaleString('pt-BR')} XP`;
  return (
    <div className={cn('flex items-center gap-2', compact && 'text-sm')}>
      <span className="font-display text-sm font-bold text-emerald">XP</span>
      <div className="flex-1">
        <div
          className="pixel-bar"
          role="progressbar"
          aria-label="Experiência no nível atual"
          aria-valuemin={0}
          aria-valuemax={span}
          aria-valuenow={within}
          aria-valuetext={text}
        >
          <span className="bg-emerald" style={{ width: `${span > 0 ? (within / span) * 100 : 0}%` }} />
        </div>
      </div>
      <span className="font-display text-xs whitespace-nowrap text-parchment">{text}</span>
    </div>
  );
}

export function LevelBadge({ level, className }: { level: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border-2 border-outline bg-violet-dark px-2 py-0.5 font-display text-sm font-bold text-gold-light shadow-[2px_2px_0_var(--color-outline)]',
        className,
      )}
    >
      Nível {level}
    </span>
  );
}

/** Moedas/cristais: null = sistema ainda não implementado (não exibe valor fictício). */
export function CurrencyDisplay({ kind, value }: { kind: 'coin' | 'crystal'; value: number | null }) {
  const label = kind === 'coin' ? 'Moedas Legacy' : 'Cristais';
  return (
    <div
      className="frame frame-sm frame-stone flex min-h-[44px] items-center gap-2 px-1 font-display font-bold"
      title={value === null ? `${label}: disponíveis na gamificação avançada (v0.9)` : label}
    >
      <PixelIcon name={kind} size={24} />
      <span className="sr-only">{label}: </span>
      <span>{value === null ? '—' : value.toLocaleString('pt-BR')}</span>
    </div>
  );
}

const STATUS: Record<'success' | 'info' | 'warning' | 'danger' | 'future' | 'ai', string> = {
  success: 'bg-emerald-dark text-parchment',
  info: 'bg-blue-dark text-parchment',
  warning: 'bg-gold text-ink',
  danger: 'bg-ruby-dark text-parchment',
  future: 'bg-surface-3 text-parchment',
  ai: 'bg-violet-dark text-parchment',
};

export function StatusBadge({
  tone,
  children,
  className,
}: {
  tone: keyof typeof STATUS;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border-2 border-outline px-2 py-0.5 text-xs font-bold whitespace-nowrap',
        STATUS[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Missão/etapa: estado acessível por texto (não só por cor). */
export function QuestCard({
  title,
  done,
  available = true,
  href,
  reward,
  icon = 'scroll',
  release,
}: {
  title: string;
  done: boolean;
  available?: boolean;
  href?: string | null;
  reward?: ReactNode;
  icon?: IconName;
  release?: string;
}) {
  const body = (
    <>
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center border-2 border-outline',
          done ? 'bg-emerald' : 'bg-[#fffaf0]',
        )}
        aria-hidden="true"
      >
        {done ? (
          <PixelIcon name="check" size={20} />
        ) : !available ? (
          <PixelIcon name="lock" size={16} />
        ) : null}
      </span>
      <PixelIcon name={icon} size={24} />
      <span className={cn('flex-1 font-semibold', done && 'line-through decoration-2 opacity-75')}>
        {title}
      </span>
      <span className="sr-only">
        {done ? '(concluída)' : available ? '(pendente)' : '(indisponível nesta versão)'}
      </span>
      {!available && release ? <StatusBadge tone="future">Em breve · {release}</StatusBadge> : null}
      {reward}
    </>
  );
  const cls = cn(
    'flex min-h-[48px] items-center gap-3 border-2 border-parchment-3 px-2 py-1 text-ink',
    done ? 'bg-[#dcefd9]' : 'bg-[#fbf3de]',
    href && available && !done && 'hover:border-gold-dark hover:bg-[#fff6dc]',
  );
  if (href && available && !done) {
    return (
      <Link to={href} className={cls}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}

export function AchievementBadge({ title, earnedAt }: { title: string; earnedAt: string }) {
  return (
    <div className="flex items-center gap-3 border-2 border-parchment-3 bg-[#fbf3de] p-2 text-ink">
      <PixelIcon name="trophy" size={32} />
      <div className="flex-1">
        <p className="font-display font-bold">{title}</p>
        <p className="text-xs text-ink-soft">
          Conquistada em {new Date(earnedAt).toLocaleDateString('pt-BR')}
        </p>
      </div>
      <PixelIcon name="check" size={20} />
    </div>
  );
}
