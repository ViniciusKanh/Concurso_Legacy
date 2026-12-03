import { memo, useMemo } from 'react';
import { DEFAULT_AVATAR, normalizeAvatar, type AvatarConfig } from '@shared/domain/avatar';
import basePalette from '@/assets/sprites/palette.json';
import { spritePaths, type Palette } from './PixelSprite';
import { avatarPalette, composeAvatar } from './avatarCompose';

const SKY = ['#3d63ad', '#4b74bd', '#5d87cb', '#7aa0d8', '#9fbbe2', '#e9c79a'];

/** Faixa do HUD (320×56): árvore, penhasco com o herói, cachoeira, montanhas e castelo. Decorativa. */
export const HudScene = memo(function HudScene({
  avatar,
  className,
}: {
  avatar: AvatarConfig | null | undefined;
  className?: string;
}) {
  const hero = useMemo(() => {
    const a = normalizeAvatar(avatar) ?? DEFAULT_AVATAR;
    return spritePaths(composeAvatar(a), { ...(basePalette as Palette), ...avatarPalette(a) });
  }, [avatar]);
  const band = 56 / SKY.length;
  return (
    <svg
      viewBox="0 0 320 56"
      shapeRendering="crispEdges"
      preserveAspectRatio="xMaxYMax meet"
      className={className}
      style={{ aspectRatio: '320 / 56' }}
      aria-hidden="true"
      focusable="false"
    >
      {SKY.map((c, i) => (
        <rect key={c} y={i * band} width="320" height={band + 1} fill={c} />
      ))}
      {/* nuvens */}
      {[
        [118, 6],
        [196, 3],
        [286, 9],
      ].map(([x, y]) => (
        <g key={x} fill="#f4f7ff">
          <rect x={x} y={y! + 2} width="18" height="3" />
          <rect x={x! + 3} y={y} width="10" height="3" />
          <rect x={x! + 12} y={y! + 1} width="4" height="2" />
        </g>
      ))}
      {/* montanhas distantes */}
      <path
        d="M150 40l10-9 6 4 9-12 8 8 7-5 12 10 9-7 10 9 9-6 12 10 10-8 14 11 14-9V56H150z"
        fill="#6b6fb0"
      />
      <path d="M175 23l4 4h-8zM199 27l3 3h-6z" fill="#e9edf8" />
      <path d="M150 46l14-6 12 4 16-7 14 5 18-6 16 6 16-4 18 5 22-4 20 5V56H150z" fill="#3f7a5a" />
      <g transform="translate(-112 0)">
        {/* castelo */}
        <g>
          <path d="M232 46h52v-6h-52z" fill="#4f8a5f" />
          <rect x="240" y="26" width="36" height="14" fill="#c9c3dd" />
          <rect x="240" y="26" width="36" height="1" fill="#e6e1f2" />
          {[240, 245, 250, 255, 260, 265, 270].map((x) => (
            <rect key={x} x={x} y="24" width="3" height="2" fill="#c9c3dd" />
          ))}
          <rect x="236" y="18" width="8" height="22" fill="#b3acca" />
          <rect x="272" y="18" width="8" height="22" fill="#b3acca" />
          <rect x="254" y="12" width="8" height="16" fill="#d6d0e6" />
          <path d="M235 18h10l-5-7zM271 18h10l-5-7zM253 12h10l-5-8z" fill="#8a5fc4" />
          <rect x="257" y="1" width="1" height="5" fill="#3b3550" />
          <rect x="258" y="1" width="5" height="3" fill="#D96C68" />
          {[239, 275, 257, 247, 266].map((x, i) => (
            <rect key={x} x={x} y={i < 2 ? 24 : i === 2 ? 18 : 31} width="2" height="3" fill="#ffd36b" />
          ))}
          <rect x="255" y="33" width="6" height="7" fill="#5c3a1a" />
        </g>
      </g>
      <g transform="translate(22 0)">
        {/* penhasco com cachoeira */}
        <path d="M150 56V40h4v-2h22v2h8v16z" fill="#6c7190" />
        <path d="M150 40h4v-2h22v2h8v2h-34z" fill="#4e9a62" />
        <rect x="168" y="42" width="7" height="14" fill="#9fd0f5" className="anim-flow" />
        <rect x="169" y="42" width="1" height="14" fill="#eaf6ff" />
        <rect x="172" y="44" width="1" height="10" fill="#d8ecff" />
      </g>
      <g transform="translate(-34 0)">
        {/* penhasco do herói */}
        <path d="M86 56V48h4v-3h44v3h6v8z" fill="#5f6580" />
        <path d="M90 45h44v2h-44z" fill="#4e9a62" />
        <rect x="90" y="47" width="44" height="1" fill="#3a7a4e" />
      </g>
      <g transform="translate(-32 0)">
        {/* árvore */}
        <rect x="54" y="26" width="7" height="30" fill="#6b4423" />
        <rect x="54" y="26" width="2" height="30" fill="#8a5a2b" />
        <path d="M40 6h12V2h14v3h10v5h6v10h-4v6H70v3H44v-3h-8v-6h-4V10h8z" fill="#2f6e46" />
        <path d="M44 8h8V5h10v3h8v4h4v7H44z" fill="#3f8a56" />
        <path d="M48 9h6V7h6v3h-12z" fill="#5fae6f" />
      </g>
      {/* floresta à frente */}
      <path d="M0 56V50h6v-3h6v3h8v-4h6v4h10v-2h8v2h12v-3h8v3h16V56z" fill="#1f4636" />
      <path d="M140 56v-3h10v-2h12v2h20v-3h14v3h30v-2h16v2h40v-3h38V56z" fill="#1f4636" />
      {/* herói (32×40) em pé no penhasco */}
      <g transform="translate(63 6)">
        {hero.map(([color, d]) => (
          <path key={color} d={d} fill={color} />
        ))}
      </g>
    </svg>
  );
});
