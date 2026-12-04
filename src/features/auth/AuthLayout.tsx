import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '@/components/brand/Logo';
import { HeroSprite, OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { useScene } from '@/lib/themeAssets';

/** Layout imersivo das telas de acesso: cenário pixel art (scripts/art/scenes.py) + pergaminho com faixa de título. */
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
  const bg = useScene('login');
  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-night px-3 py-6">
      <img
        src={bg.url}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${bg.pixel ? 'pixelated ' : ''}absolute inset-0 h-full w-full object-cover object-bottom select-none`}
      />
      {/* vinheta para leitura do formulário sem esconder o cenário */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 55%, rgb(23 26 44 / 0.55) 0%, rgb(23 26 44 / 0.15) 45%, rgb(23 26 44 / 0.45) 100%)',
        }}
        aria-hidden="true"
      />
      <div
        className="decor pointer-events-none absolute bottom-[4%] left-[5%] hidden xl:block"
        aria-hidden="true"
      >
        <HeroSprite scale={6} className="anim-float drop-shadow-[6px_6px_0_rgb(0_0_0_/_0.35)]" />
      </div>
      <div
        className="decor pointer-events-none absolute right-[5%] bottom-[4%] hidden xl:block"
        aria-hidden="true"
      >
        <OracleSprite scale={6} className="drop-shadow-[6px_6px_0_rgb(0_0_0_/_0.35)]" />
      </div>

      <main className="relative z-10 flex w-full max-w-[480px] flex-col items-center gap-2">
        <Link to="/" aria-label="Concurso Legacy — página inicial">
          <Logo
            variant="brasao"
            decorative
            className="w-[116px] drop-shadow-[4px_4px_0_rgba(0,0,0,0.55)] sm:w-[136px]"
          />
        </Link>
        <div className="frame frame-gold w-full p-0">
          <div className="frame frame-parchment relative w-full pt-9">
            {/* faixa de título (estandarte) */}
            <h1
              className="absolute -top-5 left-1/2 w-[86%] -translate-x-1/2 bg-ruby px-6 py-1.5 text-center font-display text-xl font-bold text-parchment shadow-[inset_0_-4px_0_var(--color-ruby-dark),0_0_0_3px_var(--color-outline),4px_4px_0_3px_rgb(0_0_0_/_0.3)] text-shadow-pixel sm:text-2xl"
              style={{ clipPath: 'polygon(0 0,100% 0,96% 50%,100% 100%,0 100%,4% 50%)' }}
            >
              {title}
            </h1>
            {subtitle ? (
              <p className="mb-3 text-center text-ink-soft">{subtitle}</p>
            ) : (
              <div className="mb-3" />
            )}
            {children}
          </div>
        </div>
        {footer ? <div className="mt-1 text-center text-parchment text-shadow-pixel">{footer}</div> : null}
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
      ? 'border-ruby-dark bg-[#fbe1de] text-ruby-dark'
      : tone === 'success'
        ? 'border-emerald-dark bg-[#dcefd9] text-emerald-dark'
        : 'border-blue-dark bg-[#dfeaf7] text-blue-dark';
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`mb-3 flex items-start gap-2 border-2 px-3 py-2 text-sm font-semibold shadow-[3px_3px_0_var(--color-outline)] ${cls}`}
    >
      <PixelIcon
        name={tone === 'error' ? 'warning' : tone === 'success' ? 'check' : 'info'}
        size={20}
        className="mt-0.5 shrink-0"
      />
      <span className="text-ink">{children}</span>
    </div>
  );
}
