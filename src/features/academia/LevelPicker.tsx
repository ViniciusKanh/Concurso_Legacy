import { LESSON_LEVELS, LEVEL_LABEL, type LessonLevel } from '@shared/schemas/academia';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';

const HINT: Record<LessonLevel, string> = {
  basico: 'linguagem simples, analogias e mais exemplos resolvidos',
  intermediario: 'revisão rápida da base e foco em nuances e exceções',
  avancado: 'denso: jurisprudência, divergências e pegadinhas sofisticadas',
};

/** Escolha do nível em que o Professor escreve a aula (sugerido pelos acertos na disciplina e pelo diagnóstico). */
export function LevelPicker({
  value,
  suggested,
  reason,
  onChange,
  tone = 'dark',
  disabled,
}: {
  value: LessonLevel;
  suggested: LessonLevel;
  reason: string;
  onChange: (l: LessonLevel) => void;
  tone?: 'dark' | 'parchment';
  disabled?: boolean;
}) {
  return (
    <fieldset
      className={cn('flex flex-col gap-1', tone === 'dark' ? 'text-parchment' : 'text-ink')}
      disabled={disabled}
    >
      <legend className="flex items-center gap-1 font-display font-bold">
        <PixelIcon name="star" size={18} /> Nível da aula
      </legend>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Nível da aula">
        {LESSON_LEVELS.map((lv) => (
          <button
            key={lv}
            type="button"
            role="radio"
            aria-checked={value === lv}
            onClick={() => onChange(lv)}
            title={HINT[lv]}
            className={cn(
              'flex items-center gap-1 border-2 border-outline px-3 py-1 font-display text-sm font-bold disabled:opacity-60',
              value === lv
                ? 'bg-gold text-ink shadow-[inset_0_-3px_0_var(--color-gold-dark)]'
                : tone === 'dark'
                  ? 'bg-surface-2 hover:bg-surface-3'
                  : 'bg-paper-soft hover:bg-gold/30',
            )}
          >
            {LEVEL_LABEL[lv]}
            {lv === suggested ? <PixelIcon name="check" size={14} /> : null}
          </button>
        ))}
      </div>
      <p className={cn('text-xs', tone === 'dark' ? 'text-muted' : 'text-ink-soft')}>
        Sugerido: {reason}. {HINT[value].charAt(0).toUpperCase() + HINT[value].slice(1)}.
      </p>
    </fieldset>
  );
}
