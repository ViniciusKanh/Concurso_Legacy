import { useMemo } from 'react';
import { DEFAULT_AVATAR, type AvatarConfig } from '@shared/schemas/profile';
import { PixelSprite } from './PixelSprite';
import { HERO_ROWS, heroPalette, WIZARD_PALETTE, WIZARD_ROWS } from './characters';

export function HeroSprite({
  avatar,
  scale = 4,
  className,
  title,
}: {
  avatar?: AvatarConfig | null;
  scale?: number;
  className?: string;
  title?: string;
}) {
  const palette = useMemo(() => heroPalette(avatar ?? DEFAULT_AVATAR), [avatar]);
  return <PixelSprite rows={HERO_ROWS} palette={palette} scale={scale} className={className} title={title} />;
}

export function OracleSprite({
  scale = 4,
  className,
  title,
}: {
  scale?: number;
  className?: string;
  title?: string;
}) {
  return (
    <PixelSprite
      rows={WIZARD_ROWS}
      palette={WIZARD_PALETTE}
      scale={scale}
      className={className}
      title={title}
    />
  );
}
