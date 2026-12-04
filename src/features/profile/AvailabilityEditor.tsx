import { WEEKDAYS } from '@shared/schemas/profile';
import { Select } from '@/components/ui/Form';
import { PixelIcon } from '@/components/pixel/PixelIcon';

const OPTIONS = Array.from({ length: 25 }, (_, i) => i * 30);

export function formatMinutes(m: number): string {
  if (m === 0) return 'Descanso';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
}

/** Disponibilidade semanal por dia (0 = descanso, nunca penalizado). Ordem exibida: segunda → domingo. */
export function AvailabilityEditor({
  value,
  onChange,
  error,
}: {
  value: number[];
  onChange: (v: number[]) => void;
  error?: string;
}) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const total = value.reduce((a, b) => a + b, 0);
  return (
    <fieldset className="text-ink">
      <legend className="sr-only">Disponibilidade semanal de estudos</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {order.map((d) => {
          const id = `disp-${d}`;
          const minutes = value[d] ?? 0;
          return (
            <div
              key={d}
              className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft px-2 py-1"
            >
              <label htmlFor={id} className="w-20 font-display font-bold">
                {WEEKDAYS[d]}
              </label>
              <Select
                id={id}
                value={minutes}
                onChange={(e) => {
                  const next = [...value];
                  next[d] = Number(e.target.value);
                  onChange(next);
                }}
                className="flex-1"
              >
                {OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {formatMinutes(o)}
                  </option>
                ))}
              </Select>
            </div>
          );
        })}
      </div>
      <p className="mt-3 flex items-center gap-2 font-display text-lg font-bold" aria-live="polite">
        <PixelIcon name="hourglass" size={24} /> Total semanal:{' '}
        {formatMinutes(total) === 'Descanso' ? '0h' : formatMinutes(total)}
      </p>
      {error ? (
        <p className="font-semibold text-ruby-dark" role="alert">
          {error}
        </p>
      ) : null}
      <p className="text-sm text-ink-soft">
        Dias com “Descanso” fazem parte do plano e nunca geram penalidade.
      </p>
    </fieldset>
  );
}
