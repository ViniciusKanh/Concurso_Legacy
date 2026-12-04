import { useState, type ReactNode } from 'react';
import {
  ACCESSORIES,
  DEFAULT_AVATAR,
  EYE_COLORS,
  HAIR_COLORS,
  HAIR_STYLES,
  ITEMS,
  OUTFIT_COLORS,
  OUTFITS,
  randomAvatar,
  SKIN_TONES,
  type AvatarConfig,
} from '@shared/domain/avatar';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { PixelButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

type Key = keyof AvatarConfig;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-display text-base font-bold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

/** Amostras de cor (radiogroup acessível). */
function ColorChoices<O extends Record<string, readonly [string, string, ...string[]]>>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: O;
  value: keyof O & string;
  onChange: (k: keyof O & string) => void;
}) {
  return (
    <Section title={label}>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {(Object.keys(options) as Array<keyof O & string>).map((k) => {
          const [name, ...colors] = options[k]!;
          const on = value === k;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              title={name}
              onClick={() => onChange(k)}
              className={cn(
                'flex min-h-[44px] items-center gap-2 border-2 px-2 text-sm font-semibold text-ink',
                on
                  ? 'border-ink bg-gold shadow-[2px_2px_0_var(--color-outline)]'
                  : 'border-parchment-3 bg-paper-soft hover:border-ink-soft',
              )}
            >
              <span aria-hidden="true" className="flex border-2 border-outline">
                {colors.slice(0, 3).map((c) => (
                  <span key={c} className="h-5 w-2.5" style={{ background: c }} />
                ))}
              </span>
              {name}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

/** Opções com miniatura do próprio herói usando aquela escolha. */
function SpriteChoices<K extends Key>({
  label,
  field,
  options,
  value,
  onChange,
}: {
  label: string;
  field: K;
  options: Record<string, string>;
  value: AvatarConfig;
  onChange: (v: AvatarConfig) => void;
}) {
  return (
    <Section title={label}>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="radiogroup" aria-label={label}>
        {Object.entries(options).map(([k, name]) => {
          const variant = { ...value, [field]: k } as AvatarConfig;
          const on = value[field] === k;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(variant)}
              className={cn(
                'flex flex-col items-center gap-1 border-2 p-1 text-xs font-semibold text-ink',
                on
                  ? 'border-ink bg-gold shadow-[2px_2px_0_var(--color-outline)]'
                  : 'border-parchment-3 bg-paper-soft hover:border-ink-soft',
              )}
            >
              <span className="flex h-[84px] w-full items-end justify-center overflow-hidden bg-surface-2">
                <HeroSprite avatar={variant} scale={2} />
              </span>
              {name}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

const TABS = [
  { id: 'corpo', label: 'Corpo', icon: 'user' },
  { id: 'cabelo', label: 'Cabelo', icon: 'helmet' },
  { id: 'traje', label: 'Traje', icon: 'shield' },
  { id: 'acessorio', label: 'Acessório', icon: 'star' },
  { id: 'item', label: 'Item', icon: 'swords' },
] as const;

/** Forja do herói: personalização cosmética em camadas, com prévia ao vivo. */
export function AvatarEditor({
  value,
  onChange,
}: {
  value: AvatarConfig;
  onChange: (v: AvatarConfig) => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('corpo');
  const set = <K extends Key>(k: K, v: AvatarConfig[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col items-center gap-3">
        <div className="frame frame-gold relative w-full max-w-[300px]">
          <div
            className="relative flex h-[330px] items-end justify-center overflow-hidden"
            style={{
              background:
                'linear-gradient(#262b66 0%, #3a3a84 45%, #5b4b98 70%, #2f5a44 70.5%, #1f4636 100%)',
            }}
          >
            <div
              aria-hidden="true"
              className="absolute bottom-0 h-6 w-40 bg-[#5f6580] shadow-[inset_0_4px_0_#8a90a8,0_-2px_0_#1b1530]"
            />
            <div className="relative mb-4">
              <HeroSprite avatar={value} scale={7} title="Pré-visualização do seu herói" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <PixelButton size="sm" variant="ai" icon="star" onClick={() => onChange(randomAvatar())}>
            Aleatório
          </PixelButton>
          <PixelButton size="sm" variant="ghost" icon="cycle" onClick={() => onChange(DEFAULT_AVATAR)}>
            Padrão
          </PixelButton>
        </div>
      </div>
      <div>
        <div role="tablist" aria-label="Partes do herói" className="mb-3 flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex min-h-[44px] items-center gap-1 border-2 border-outline px-2 font-display text-sm font-bold',
                tab === t.id ? 'bg-gold text-ink' : 'bg-surface-2 text-parchment hover:bg-surface-3',
              )}
            >
              <PixelIcon name={t.icon} size={20} />
              {t.label}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="flex flex-col gap-4">
          {tab === 'corpo' ? (
            <>
              <ColorChoices
                label="Tom de pele"
                options={SKIN_TONES}
                value={value.skin}
                onChange={(v) => set('skin', v)}
              />
              <ColorChoices
                label="Olhos"
                options={EYE_COLORS}
                value={value.eyes}
                onChange={(v) => set('eyes', v)}
              />
            </>
          ) : null}
          {tab === 'cabelo' ? (
            <>
              <SpriteChoices
                label="Estilo"
                field="hairStyle"
                options={HAIR_STYLES}
                value={value}
                onChange={onChange}
              />
              <ColorChoices
                label="Cor do cabelo"
                options={HAIR_COLORS}
                value={value.hairColor}
                onChange={(v) => set('hairColor', v)}
              />
            </>
          ) : null}
          {tab === 'traje' ? (
            <>
              <SpriteChoices
                label="Classe"
                field="outfit"
                options={OUTFITS}
                value={value}
                onChange={onChange}
              />
              <ColorChoices
                label="Cor principal (capa e detalhes)"
                options={OUTFIT_COLORS}
                value={value.primary}
                onChange={(v) => set('primary', v)}
              />
              <ColorChoices
                label="Cor secundária (roupa)"
                options={OUTFIT_COLORS}
                value={value.secondary}
                onChange={(v) => set('secondary', v)}
              />
              <Section title="Capa">
                <div className="flex gap-2" role="radiogroup" aria-label="Capa">
                  {[true, false].map((on) => (
                    <button
                      key={String(on)}
                      type="button"
                      role="radio"
                      aria-checked={value.cape === on}
                      onClick={() => set('cape', on)}
                      className={cn(
                        'min-h-[44px] border-2 px-3 font-semibold text-ink',
                        value.cape === on ? 'border-ink bg-gold' : 'border-parchment-3 bg-paper-soft',
                      )}
                    >
                      {on ? 'Com capa' : 'Sem capa'}
                    </button>
                  ))}
                </div>
                {value.outfit === 'mago' ? (
                  <p className="text-xs text-ink-soft">
                    O manto do mago já cobre as costas: a capa não aparece nesta classe.
                  </p>
                ) : null}
              </Section>
            </>
          ) : null}
          {tab === 'acessorio' ? (
            <SpriteChoices
              label="Acessório"
              field="accessory"
              options={ACCESSORIES}
              value={value}
              onChange={onChange}
            />
          ) : null}
          {tab === 'item' ? (
            <SpriteChoices
              label="Item na mão"
              field="item"
              options={ITEMS}
              value={value}
              onChange={onChange}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
