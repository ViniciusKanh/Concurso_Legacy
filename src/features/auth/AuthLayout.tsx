import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PixelScene } from '@/components/pixel/PixelScene';
import { Logo } from '@/components/brand/Logo';
import { HeroSprite, OracleSprite } from '@/components/pixel/HeroSprite';

/** Layout imersivo das telas de acesso: cenário medieval + pergaminho central. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-night px-3 py-6">
      <PixelScene variant="night" className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-night/40" aria-hidden="true" />
      <div
        className="decor pointer-events-none absolute bottom-6 left-[6%] hidden xl:block"
        aria-hidden="true"
      >
        <HeroSprite scale={6} className="anim-float" />
      </div>
      <div
        className="decor pointer-events-none absolute right-[6%] bottom-6 hidden xl:block"
        aria-hidden="true"
      >
        <OracleSprite scale={6} />
      </div>
      <main className="relative z-10 flex w-full max-w-[460px] flex-col items-center gap-3">
        <Link to="/" aria-label="Concurso Legacy — página inicial">
          <Logo
            variant="brasao"
            decorative
            className="w-[120px] drop-shadow-[4px_4px_0_rgba(0,0,0,0.5)] sm:w-[140px]"
          />
        </Link>
        <div className="frame frame-parchment w-full">
          <h1 className="text-center text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
          {subtitle ? (
            <p className="mt-1 mb-3 text-center text-ink-soft">{subtitle}</p>
          ) : (
            <div className="mb-3" />
          )}
          {children}
        </div>
        {footer ? <div className="text-center text-parchment text-shadow-pixel">{footer}</div> : null}
      </main>
    </div>
  );
}

export function FormAlert({
  tone = 'error',
  children,
}: {
  tone?: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  const cls =
    tone === 'error'
      ? 'border-ruby-dark bg-[#fbe1de]'
      : tone === 'success'
        ? 'border-emerald-dark bg-[#dcefd9]'
        : 'border-blue-dark bg-[#dfeaf7]';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`mb-3 border-2 px-3 py-2 text-sm font-semibold text-ink ${cls}`}
    >
      {children}
    </div>
  );
}
