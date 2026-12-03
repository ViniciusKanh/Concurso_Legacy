import { memo, useMemo, type ReactElement } from 'react';

/** PRNG determinístico (mulberry32) — o cenário é sempre igual, sem "piscar" entre renderizações. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const W = 320;
const H = 140;

type Variant = 'dusk' | 'night';
const SKY: Record<Variant, string[]> = {
  dusk: ['#1b1f4a', '#262b66', '#3a3a84', '#5b4b98', '#8a5d9e', '#c4768c', '#ec9a6c'],
  night: ['#0d1030', '#121640', '#181d52', '#1f2662', '#283072', '#33397f', '#41478d'],
};

function ridge(seed: number, base: number, amp: number, step: number): string {
  const r = rng(seed);
  let y = base;
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += step) {
    y = Math.max(base - amp, Math.min(base + amp / 3, y + Math.round((r() - 0.5) * amp * 0.9)));
    d += `L${x} ${y}h${step}`;
  }
  return `${d}V${H}Z`;
}

function pine(x: number, y: number, s: number, fill: string, key: string): ReactElement {
  // Pinheiro em degraus (3 camadas)
  const parts = [
    `M${x} ${y - 6 * s}h${s}v${s}h${s}v${s}h-${3 * s}v-${s}h${s}z`,
    `M${x - s} ${y - 4 * s}h${3 * s}v${s}h${s}v${s}h-${5 * s}v-${s}h${s}z`,
    `M${x - 2 * s} ${y - 2 * s}h${5 * s}v${s}h${s}v${s}h-${7 * s}v-${s}h${s}z`,
  ];
  return <path key={key} d={parts.join('')} fill={fill} />;
}

interface PixelSceneProps {
  variant?: Variant;
  className?: string;
  castle?: boolean;
  waterfall?: boolean;
  /** Enquadramento (preserveAspectRatio). */
  align?: string;
}

/** Paisagem medieval original em pixel art (decorativa, aria-hidden). */
export const PixelScene = memo(function PixelScene({
  variant = 'dusk',
  className,
  castle = true,
  waterfall = true,
  align = 'xMidYMax slice',
}: PixelSceneProps) {
  const sky = SKY[variant];
  const stars = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 38 }, (_, i) => ({
      x: Math.floor(r() * W),
      y: Math.floor(r() * 46),
      big: r() > 0.85,
      tw: i % 4 === 0,
    }));
  }, []);
  const trees = useMemo(() => {
    const r = rng(42);
    const back: Array<[number, number]> = [];
    const front: Array<[number, number]> = [];
    for (let x = -4; x < W + 8; x += 7 + Math.floor(r() * 5)) back.push([x, 118 + Math.floor(r() * 6)]);
    for (let x = -6; x < W + 8; x += 10 + Math.floor(r() * 8)) front.push([x, 134 + Math.floor(r() * 6)]);
    return { back, front };
  }, []);
  const bandH = Math.ceil(78 / sky.length);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={align}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {sky.slice(0, -1).map((c, i) => (
          <pattern key={c} id={`dither-${variant}-${i}`} width="2" height="2" patternUnits="userSpaceOnUse">
            <rect width="2" height="2" fill={c} />
            <rect width="1" height="1" fill={sky[i + 1]} />
            <rect x="1" y="1" width="1" height="1" fill={sky[i + 1]} />
          </pattern>
        ))}
        <pattern id="water" width="4" height="8" patternUnits="userSpaceOnUse">
          <rect width="4" height="8" fill="#75A9DF" />
          <rect width="1" height="5" fill="#d8ecff" />
          <rect x="2" y="3" width="1" height="4" fill="#b5d4f4" />
        </pattern>
      </defs>

      {/* Céu em faixas com transição pontilhada (dithering) */}
      <rect width={W} height={H} fill={sky[sky.length - 1]} />
      {sky.map((c, i) => (
        <g key={c}>
          <rect y={i * bandH} width={W} height={bandH} fill={c} />
          {i < sky.length - 1 ? (
            <rect y={(i + 1) * bandH - 2} width={W} height={2} fill={`url(#dither-${variant}-${i})`} />
          ) : null}
        </g>
      ))}
      {stars.map((s, i) => (
        <rect
          key={i}
          x={s.x}
          y={s.y}
          width={s.big ? 2 : 1}
          height={s.big ? 2 : 1}
          fill="#fff6d8"
          className={s.tw ? 'anim-twinkle' : undefined}
        />
      ))}
      {/* Lua */}
      <g fill="#fff0c4">
        <rect x={254} y={14} width={10} height={14} />
        <rect x={252} y={16} width={14} height={10} />
        <rect x={251} y={18} width={16} height={6} />
      </g>
      <rect x={258} y={17} width={3} height={2} fill="#e9d59a" />

      {/* Montanhas distantes e médias */}
      <path d={ridge(3, 62, 22, 8)} fill={variant === 'dusk' ? '#4a3f7e' : '#232a5c'} />
      <path d={ridge(11, 80, 18, 6)} fill={variant === 'dusk' ? '#33406e' : '#1c2550'} />

      {/* Colina com castelo */}
      <path d="M150 96h10v-4h12v-4h24v-2h20v2h18v4h12v4h14v44H150z" fill="#2f5a44" />
      {castle ? (
        <g>
          <rect x={186} y={58} width={44} height={30} fill="#7f7aa0" />
          <rect x={186} y={58} width={44} height={2} fill="#a7a2c4" />
          {[0, 8, 16, 24, 32, 40].map((d) => (
            <rect key={d} x={186 + d} y={54} width={4} height={4} fill="#7f7aa0" />
          ))}
          <rect x={178} y={44} width={12} height={44} fill="#6c6790" />
          <rect x={226} y={44} width={12} height={44} fill="#6c6790" />
          <rect x={202} y={34} width={12} height={28} fill="#8c86ad" />
          <path
            d="M176 44h16l-8-10zM224 44h16l-8-10zM200 34h16l-8-12z"
            fill="#A48CD9"
            shapeRendering="crispEdges"
          />
          <rect x={207} y={14} width={1} height={10} fill="#3b3550" />
          <rect x={208} y={14} width={7} height={4} fill="#D96C68" />
          <rect x={183} y={24} width={1} height={8} fill="#3b3550" />
          <rect x={184} y={24} width={5} height={3} fill="#D96C68" />
          {[
            [182, 52],
            [230, 52],
            [206, 42],
            [194, 66],
            [218, 66],
            [182, 64],
            [230, 64],
          ].map(([x, y]) => (
            <rect
              key={`${x}-${y}`}
              x={x}
              y={y}
              width={3}
              height={4}
              fill="#ffd36b"
              className="anim-flicker"
            />
          ))}
          <rect x={202} y={74} width={12} height={14} fill="#3b2a1a" />
          <rect x={204} y={76} width={8} height={12} fill="#5c3a1a" />
          {/* Trilha dourada */}
          <path d="M206 88h4v6h6v6h6v8h-6v-6h-6v-6h-4z" fill="#d9a443" />
        </g>
      ) : null}

      {/* Penhasco com cachoeira */}
      {waterfall ? (
        <g>
          <path d="M40 140V88h8v-6h22v4h10v54z" fill="#4a4f6b" />
          <path d="M40 88h8v-6h22v4h10v2H40z" fill="#3a7a52" />
          <rect x={56} y={86} width={10} height={54} fill="url(#water)" className="anim-flow" />
          <rect x={52} y={126} width={18} height={4} fill="#d8ecff" />
          <rect x={48} y={130} width={26} height={10} fill="#75A9DF" />
        </g>
      ) : null}

      {/* Florestas em duas camadas */}
      <rect y={118} width={W} height={22} fill="#1f4636" />
      {trees.back.map(([x, y], i) => pine(x, y, 2, '#265840', `b${i}`))}
      <rect y={132} width={W} height={8} fill="#163828" />
      {trees.front.map(([x, y], i) => pine(x, y, 3, '#183f2c', `f${i}`))}
    </svg>
  );
});
