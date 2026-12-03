import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Nicho de pedra com estandarte azul, onde o herói é exibido (card "Minha Jornada"). */
export function HeroAlcove({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative overflow-hidden', className)}>
      <svg
        viewBox="0 0 60 70"
        shapeRendering="crispEdges"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <rect width="60" height="70" fill="#3b4058" />
        {Array.from({ length: 12 }, (_, r) =>
          Array.from({ length: 6 }, (_, c) => (
            <rect
              key={`${r}-${c}`}
              x={c * 10 + (r % 2 ? 5 : 0) - 5}
              y={r * 6}
              width="9"
              height="5"
              fill={(r + c) % 3 ? '#454b66' : '#4f5573'}
            />
          )),
        )}
        <path d="M8 70V22h2v-5h2v-3h3v-2h4v-2h22v2h4v2h3v3h2v5h2v48z" fill="#1b1530" />
        <path d="M10 70V23h2v-5h2v-3h3v-2h4v-1h18v1h4v2h3v3h2v5h2v47z" fill="#1d2244" />
        <path d="M10 70V23h2v-5h2v-3h3v-2h4v-1h18v1h4v2h3v3h2v5h2v47z" fill="url(#alcove-light)" />
        <defs>
          <linearGradient id="alcove-light" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2b3270" />
            <stop offset="1" stopColor="#141831" />
          </linearGradient>
        </defs>
        {/* estandarte */}
        <rect x="35" y="16" width="12" height="2" fill="#9a6b25" />
        <path d="M36 18h10v26l-5-4-5 4z" fill="#3f6fa8" />
        <rect x="36" y="18" width="10" height="2" fill="#75A9DF" />
        <rect x="40" y="25" width="2" height="7" fill="#E9B95E" />
        <rect x="38" y="27" width="6" height="2" fill="#E9B95E" />
        {/* piso */}
        <rect x="10" y="62" width="40" height="8" fill="#5f6580" />
        <rect x="10" y="62" width="40" height="1" fill="#8a90a8" />
      </svg>
      <div className="relative flex h-full items-end justify-center pb-[6%]">{children}</div>
    </div>
  );
}
