import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

export interface Crumb {
  label: string;
  to?: string;
}

export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Trilha de navegação">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted">
        {items.map((c, i) => (
          <li key={c.label} className="flex items-center gap-1">
            {i > 0 ? <span aria-hidden="true">›</span> : null}
            {c.to ? (
              <Link to={c.to} className="underline-offset-4 hover:text-gold hover:underline">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-parchment">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Cabeçalho de página em faixa dourada, como nos protótipos. */
export function PageHeader({
  icon,
  title,
  subtitle,
  breadcrumb,
  action,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  breadcrumb?: Crumb[];
  action?: ReactNode;
}) {
  return (
    <header className="frame frame-gold-night mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name={icon} size={36} />
        </span>
        <div>
          <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">{title}</h1>
          {subtitle ? <p className="text-sm text-muted sm:text-base">{subtitle}</p> : null}
        </div>
      </div>
      <div className="flex flex-col items-start gap-2 sm:items-end">
        {breadcrumb ? <Breadcrumb items={breadcrumb} /> : null}
        {action}
      </div>
    </header>
  );
}

export interface TabItem {
  id: string;
  label: string;
  icon?: IconName;
  content: ReactNode;
}

/** Abas acessíveis (setas, Home/End), padrão WAI-ARIA. */
export function Tabs({
  items,
  value,
  onChange,
  label,
}: {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const base = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const idx = Math.max(
    0,
    items.findIndex((i) => i.id === value),
  );
  const onKey = (e: KeyboardEvent) => {
    let next: number;
    if (e.key === 'ArrowRight') next = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else return;
    e.preventDefault();
    onChange(items[next]!.id);
    refs.current[next]?.focus();
  };
  const current = items[idx]!;
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex flex-wrap gap-1" onKeyDown={onKey}>
        {items.map((t, i) => {
          const selected = t.id === current.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              role="tab"
              type="button"
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(t.id)}
              className={cn(
                'flex min-h-[44px] items-center gap-2 border-2 border-outline px-3 font-display font-bold',
                selected
                  ? 'bg-gold text-ink shadow-[inset_0_-3px_0_var(--color-gold-dark)]'
                  : 'bg-surface-2 text-parchment hover:bg-surface-3',
              )}
            >
              {t.icon ? <PixelIcon name={t.icon} size={20} /> : null}
              {t.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${base}-panel-${current.id}`}
        aria-labelledby={`${base}-tab-${current.id}`}
        className="pt-4"
        tabIndex={0}
      >
        {current.content}
      </div>
    </div>
  );
}
