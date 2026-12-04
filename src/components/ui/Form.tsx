import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
  className?: string;
}

/** Associa rótulo, dica e erro ao controle (acessível por leitor de tela). */
export function FormField({ label, hint, error, required, children, className }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-semibold text-ink">
        {label}
        {required ? (
          <span className="text-ruby-dark" aria-hidden="true">
            {' '}
            *
          </span>
        ) : null}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint ? (
        <p id={hintId} className="text-sm text-ink-soft">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errId} className="flex items-center gap-1 text-sm font-semibold text-ruby-dark" role="alert">
          <PixelIcon name="warning" size={16} /> {error}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(function Input({ className, invalid, ...rest }, ref) {
  return (
    <input ref={ref} className={cn('pixel-input', className)} aria-invalid={invalid || undefined} {...rest} />
  );
});

export const PasswordInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(function PasswordInput({ className, invalid, ...rest }, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        ref={ref}
        type={visible ? 'text' : 'password'}
        className={cn('pixel-input pr-14', className)}
        aria-invalid={invalid || undefined}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-1 flex h-10 w-11 -translate-y-1/2 items-center justify-center hover:bg-parchment-2"
        aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={visible}
      >
        <PixelIcon name={visible ? 'eyeoff' : 'eye'} size={24} />
      </button>
    </div>
  );
});

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }
>(function Select({ className, invalid, children, ...rest }, ref) {
  return (
    <select
      ref={ref}
      className={cn('pixel-input cursor-pointer', className)}
      aria-invalid={invalid || undefined}
      {...rest}
    >
      {children}
    </select>
  );
});

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  error?: string;
}

/** Caixa de seleção com aparência pixelada; usa input nativo (teclado e leitores de tela). */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, error, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const cid = id ?? autoId;
  return (
    <div className={className}>
      <label htmlFor={cid} className="flex min-h-[44px] cursor-pointer items-start gap-3 py-1 text-ink">
        <input
          ref={ref}
          id={cid}
          type="checkbox"
          className="peer sr-only"
          aria-invalid={error ? true : undefined}
          {...rest}
        />
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 border-ink bg-paper-soft shadow-[inset_2px_2px_0_rgb(41_34_56/0.15)] peer-checked:bg-emerald peer-focus-visible:outline-3 peer-focus-visible:outline-blue-dark peer-checked:[&>svg]:block"
        >
          <svg viewBox="0 0 8 8" width="16" height="16" shapeRendering="crispEdges" className="hidden">
            <path d="M1 4h1v1h1v1h1V5h1V4h1V3h1V2h1v1H7v1H6v1H5v1H4v1H3V6H2V5H1z" fill="#fffaf0" />
          </svg>
        </span>
        <span className="leading-snug">{label}</span>
      </label>
      {error ? (
        <p className="ml-9 text-sm font-semibold text-ruby-dark" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
});
