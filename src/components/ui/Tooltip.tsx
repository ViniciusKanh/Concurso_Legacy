import { useId, type ReactNode } from 'react';

/** Dica exibida ao passar o mouse OU focar via teclado. */
export function Tooltip({ content, children }: { content: string; children: ReactNode }) {
  const id = useId();
  return (
    <span className="group relative inline-flex" aria-describedby={id}>
      {children}
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-max max-w-[240px] -translate-x-1/2 border-2 border-outline bg-ink px-2 py-1 text-xs text-parchment shadow-[2px_2px_0_var(--color-outline)] group-focus-within:block group-hover:block"
      >
        {content}
      </span>
    </span>
  );
}
