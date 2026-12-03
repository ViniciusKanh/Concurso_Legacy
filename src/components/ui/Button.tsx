import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

export type ButtonVariant = 'primary' | 'secondary' | 'ai' | 'danger' | 'gold' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

const SIZE: Record<Size, string> = {
  sm: 'text-sm min-h-[40px]! px-2!',
  md: '',
  lg: 'text-xl! min-h-[56px]! px-5!',
};

export function buttonClasses(variant: ButtonVariant = 'primary', size: Size = 'md', full = false) {
  return cn('pixel-btn', `pixel-btn-${variant}`, SIZE[size], full && 'w-full');
}

interface PixelButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: Size;
  icon?: IconName;
  loading?: boolean;
  full?: boolean;
  children: ReactNode;
}

export const PixelButton = forwardRef<HTMLButtonElement, PixelButtonProps>(function PixelButton(
  {
    variant = 'primary',
    size = 'md',
    icon,
    loading,
    full,
    children,
    className,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonClasses(variant, size, full), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <PixelIcon name="hourglass" size={20} className="anim-float" />
      ) : icon ? (
        <PixelIcon name={icon} size={size === 'lg' ? 28 : 20} />
      ) : null}
      <span>{loading ? 'Aguarde…' : children}</span>
    </button>
  );
});

interface PixelLinkProps extends LinkProps {
  variant?: ButtonVariant;
  size?: Size;
  icon?: IconName;
  full?: boolean;
}

export function PixelLinkButton({
  variant = 'primary',
  size = 'md',
  icon,
  full,
  className,
  children,
  ...rest
}: PixelLinkProps) {
  return (
    <Link className={cn(buttonClasses(variant, size, full), className)} {...rest}>
      {icon ? <PixelIcon name={icon} size={size === 'lg' ? 28 : 20} /> : null}
      <span>{children as ReactNode}</span>
    </Link>
  );
}

/** Ação de módulo futuro: visível, mas claramente indisponível (sem simular funcionalidade). */
export function FutureButton({
  children,
  release,
  icon,
  variant = 'ghost',
  full,
}: {
  children: ReactNode;
  release: string;
  icon?: IconName;
  variant?: ButtonVariant;
  full?: boolean;
}) {
  return (
    <button
      type="button"
      className={buttonClasses(variant, 'md', full)}
      aria-disabled="true"
      title={`Disponível a partir da versão ${release}`}
      onClick={(e) => e.preventDefault()}
    >
      {icon ? <PixelIcon name={icon} size={20} /> : <PixelIcon name="lock" size={20} />}
      <span>{children}</span>
      <span className="font-body text-xs font-semibold opacity-90">({release})</span>
    </button>
  );
}
