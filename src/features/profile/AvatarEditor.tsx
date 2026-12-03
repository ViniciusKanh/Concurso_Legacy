import type { AvatarConfig } from '@shared/schemas/profile';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { CAPE, CAPE_LABEL, HAIR, HAIR_LABEL, SKIN, SKIN_LABEL } from '@/components/pixel/characters';
import { cn } from '@/lib/cn';

function Swatches<K extends string>({
  legend,
  options,
  labels,
  value,
  onChange,
}: {
  legend: string;
  options: Record<K, [string, string]>;
  labels: Record<K, string>;
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 font-display font-bold text-ink">{legend}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={legend}>
        {(Object.keys(options) as K[]).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={value === k}
            onClick={() => onChange(k)}
            className={cn(
              'flex min-h-[44px] items-center gap-2 border-2 px-2 text-sm font-semibold text-ink',
              value === k ? 'border-ink bg-gold' : 'border-parchment-3 bg-[#fbf3de] hover:border-ink-soft',
            )}
          >
            <span
              aria-hidden="true"
              className="h-5 w-5 border-2 border-outline"
              style={{ background: options[k][0] }}
            />
            {labels[k]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Personalização cosmética do herói (sem impacto em notas ou progresso). */
export function AvatarEditor({
  value,
  onChange,
}: {
  value: AvatarConfig;
  onChange: (v: AvatarConfig) => void;
}) {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[auto_1fr]">
      <div className="frame frame-gold mx-auto flex h-[200px] w-[180px] items-end justify-center bg-surface">
        <HeroSprite avatar={value} scale={7} title="Pré-visualização do seu herói" />
      </div>
      <div className="flex flex-col gap-3">
        <Swatches
          legend="Tom de pele"
          options={SKIN}
          labels={SKIN_LABEL}
          value={value.skin}
          onChange={(skin) => onChange({ ...value, skin })}
        />
        <Swatches
          legend="Cabelo"
          options={HAIR}
          labels={HAIR_LABEL}
          value={value.hair}
          onChange={(hair) => onChange({ ...value, hair })}
        />
        <Swatches
          legend="Capa"
          options={CAPE}
          labels={CAPE_LABEL}
          value={value.cape}
          onChange={(cape) => onChange({ ...value, cape })}
        />
      </div>
    </div>
  );
}
