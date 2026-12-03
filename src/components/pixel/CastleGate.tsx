import { memo } from 'react';

/** Portão do castelo com tochas e estandartes (rodapé do menu lateral). Pixel art em SVG, decorativa. */
export const CastleGate = memo(function CastleGate({ className }: { className?: string }) {
  const bricks: Array<[number, number, number]> = [];
  for (let y = 10; y < 80; y += 6) {
    const off = (y / 6) % 2 === 0 ? 0 : 6;
    for (let x = -off; x < 120; x += 12) bricks.push([x, y, (x * 7 + y * 3) % 3]);
  }
  const shades = ['#3b4058', '#353a52', '#41465f'];
  return (
    <svg viewBox="0 0 120 80" shapeRendering="crispEdges" className={className} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMax meet">
      <rect width="120" height="80" fill="#1c2034" />
      {bricks.map(([x, y, s], i) => (
        <g key={i}>
          <rect x={x} y={y} width="11" height="5" fill={shades[s]} />
          <rect x={x} y={y} width="11" height="1" fill="#4a5070" />
        </g>
      ))}
      {/* ameias */}
      {[0, 16, 32, 48, 64, 80, 96, 112].map((x) => (
        <rect key={x} x={x} y="4" width="10" height="6" fill="#4a5070" />
      ))}
      <rect y="9" width="120" height="2" fill="#2c3048" />
      {/* arco do portão */}
      <path d="M40 80V46h2v-4h2v-3h3v-2h4v-1h18v1h4v2h3v3h2v4h2v34z" fill="#1b1530" />
      <path d="M43 80V47h2v-4h2v-2h3v-2h4v-1h12v1h4v2h3v2h2v4h2v33z" fill="#6b4a2a" />
      {[47, 53, 59, 65, 71].map((x) => (
        <rect key={x} x={x} y="40" width="1" height="40" fill="#4e331c" />
      ))}
      <rect x="43" y="52" width="34" height="2" fill="#5f6580" />
      <rect x="43" y="66" width="34" height="2" fill="#5f6580" />
      <rect x="63" y="58" width="2" height="3" fill="#E9B95E" />
      {/* degraus */}
      <rect x="36" y="76" width="48" height="4" fill="#5f6580" />
      <rect x="36" y="76" width="48" height="1" fill="#8a90a8" />
      {/* estandartes */}
      {[16, 90].map((x) => (
        <g key={x}>
          <rect x={x - 1} y="12" width="16" height="2" fill="#9a6b25" />
          <path d={`M${x} 14h14v26l-7-5-7 5z`} fill="#b84a46" />
          <path d={`M${x} 14h14v2h-14z`} fill="#D96C68" />
          <rect x={x + 6} y="20" width="2" height="8" fill="#E9B95E" />
          <rect x={x + 4} y="22" width="6" height="2" fill="#E9B95E" />
        </g>
      ))}
      {/* tochas */}
      {[33, 84].map((x) => (
        <g key={x}>
          <rect x={x} y="50" width="3" height="10" fill="#5c3a1a" />
          <rect x={x - 1} y="49" width="5" height="2" fill="#9a6b25" />
          <g className="anim-flicker">
            <rect x={x - 1} y="43" width="5" height="6" fill="#e9873a" />
            <rect x={x} y="40" width="3" height="5" fill="#ffd36b" />
            <rect x={x + 1} y="38" width="1" height="3" fill="#fff0c4" />
          </g>
        </g>
      ))}
    </svg>
  );
});
