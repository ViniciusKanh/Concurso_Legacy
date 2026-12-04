import { memo, useMemo } from 'react';
import { DEFAULT_AVATAR, normalizeAvatar, type AvatarConfig } from '@shared/domain/avatar';
import basePalette from '@/assets/sprites/palette.json';
import landscapeUrl from '@/assets/scenes/hud-landscape.png';
import libraryUrl from '@/assets/scenes/hud-library.png';
import anchors from '@/assets/scenes/anchors.json';
import { spritePaths, type Palette } from './PixelSprite';
import { avatarPalette, composeAvatar } from './avatarCompose';

export type SceneName = 'landscape' | 'library';
const SRC: Record<SceneName, string> = { landscape: landscapeUrl, library: libraryUrl };
/** Dimensões nativas das cenas (scripts/art/scenes.py); exibidas em escala inteira, sem suavização. */
const SCENE_W = 600;
const SCENE_H = 56;

/**
 * Cena pintada do cabeçalho com o herói do jogador sobreposto no ponto de apoio da arte
 * (penhasco na paisagem; piso da biblioteca). Puramente decorativa.
 */
export const HudScene = memo(function HudScene({
  scene,
  avatar,
  className,
}: {
  scene: SceneName;
  avatar: AvatarConfig | null | undefined;
  className?: string;
}) {
  const hero = useMemo(() => {
    const a = normalizeAvatar(avatar) ?? DEFAULT_AVATAR;
    return spritePaths(composeAvatar(a), { ...(basePalette as Palette), ...avatarPalette(a) });
  }, [avatar]);
  const anchor = anchors[scene];
  return (
    <div
      className={className ?? 'relative'}
      style={{ aspectRatio: `${SCENE_W} / ${SCENE_H}` }}
      aria-hidden="true"
    >
      <img
        src={SRC[scene]}
        alt=""
        className="pixelated absolute inset-0 h-full w-full select-none"
        draggable={false}
      />
      <svg
        viewBox="0 0 32 40"
        shapeRendering="crispEdges"
        className="absolute"
        style={{
          left: `${(anchor.heroCenterX / SCENE_W) * 100}%`,
          bottom: `${((SCENE_H - anchor.heroBase) / SCENE_H) * 100}%`,
          height: '50%',
          aspectRatio: '32 / 40',
          transform: 'translateX(-50%)',
        }}
        focusable="false"
      >
        {hero.map(([color, d]) => (
          <path key={color} d={d} fill={color} />
        ))}
      </svg>
    </div>
  );
});

/** Cena por rota: telas de estudo usam a biblioteca; as demais, a paisagem do reino. */
export function sceneForPath(pathname: string): SceneName {
  return /^\/app\/(oraculo|academia|biblioteca|aulas|revisoes)/.test(pathname) ? 'library' : 'landscape';
}
