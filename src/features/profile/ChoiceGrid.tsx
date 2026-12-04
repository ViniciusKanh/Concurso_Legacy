import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';

/** Opções grandes e tocáveis (radio ou multiseleção), acessíveis por teclado. */
export function ChoiceGrid<K extends string>({
  legend,
  options,
  value,
  onChange,
  multiple,
  error,
  columns = 2,
}: {
  legend: string;
  options: Record<K, string>;
  value: K[];
  onChange: (v: K[]) => void;
  multiple?: boolean;
  error?: string;
  columns?: 1 | 2 | 3;
}) {
  const toggle = (k: K) => {
    if (!multiple) return onChange([k]);
    onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  };
  return (
    <fieldset>
      <legend className="mb-2 font-display text-lg font-bold text-ink">{legend}</legend>
      <div
        className={cn('grid gap-2', columns === 2 && 'sm:grid-cols-2', columns === 3 && 'sm:grid-cols-3')}
        role={multiple ? 'group' : 'radiogroup'}
        aria-label={legend}
      >
        {(Object.keys(options) as K[]).map((k) => {
          const on = value.includes(k);
          return (
            <button
              key={k}
              type="button"
              role={multiple ? 'checkbox' : 'radio'}
              aria-checked={on}
              onClick={() => toggle(k)}
              className={cn(
                'flex min-h-[48px] items-center gap-2 border-2 px-3 text-left font-semibold text-ink',
                on
                  ? 'border-ink bg-gold shadow-[2px_2px_0_var(--color-outline)]'
                  : 'border-parchment-3 bg-paper-soft hover:border-ink-soft',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center border-2 border-ink',
                  multiple ? '' : 'rounded-full',
                  on && 'bg-emerald',
                )}
              >
                {on ? <PixelIcon name="check" size={12} /> : null}
              </span>
              {options[k]}
            </button>
          );
        })}
      </div>
      {error ? (
        <p className="mt-1 font-semibold text-ruby-dark" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
