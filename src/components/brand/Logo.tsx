import brasao from '@/assets/brand/brasao.webp';
import horizontal from '@/assets/brand/logo-horizontal.webp';
import horizontalSm from '@/assets/brand/logo-horizontal-sm.webp';
import appIcon from '@/assets/brand/app-icon.webp';
import { cn } from '@/lib/cn';

/**
 * Variantes da marca (02_IDENTIDADE_VISUAL.md):
 * - horizontal: landing e cabeçalhos públicos;
 * - brasao: login, cadastro, onboarding e menu lateral;
 * - icon: mobile compacto (favicon/PWA usam os PNG em /public).
 * Arquivos originais preservados em docs/brand/originais.
 */
export function Logo({
  variant,
  className,
  decorative,
}: {
  variant: 'horizontal' | 'brasao' | 'icon';
  className?: string;
  decorative?: boolean;
}) {
  const alt = decorative ? '' : 'Concurso Legacy';
  if (variant === 'horizontal') {
    return (
      <img
        src={horizontal}
        srcSet={`${horizontalSm} 520w, ${horizontal} 1041w`}
        sizes="(max-width: 640px) 90vw, 520px"
        alt={alt}
        width={1041}
        height={525}
        className={cn('h-auto', className)}
      />
    );
  }
  if (variant === 'icon') return <img src={appIcon} alt={alt} width={64} height={64} className={className} />;
  return <img src={brasao} alt={alt} width={288} height={323} className={cn('h-auto', className)} />;
}
