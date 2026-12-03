import { useMemo } from 'react';
import { DEFAULT_AVATAR, normalizeAvatar, type AvatarConfig } from '@shared/domain/avatar';
import { PixelSprite } from './PixelSprite';
import { avatarPalette, composeAvatar } from './avatarCompose';
import { WIZARD_PALETTE, WIZARD_ROWS } from './characters';

/** Herói do jogador (32×40), composto em camadas a partir da configuração do avatar. */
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
  const a = useMemo(() => normalizeAvatar(avatar) ?? DEFAULT_AVATAR, [avatar]);
  const rows = useMemo(() => composeAvatar(a), [a]);
  const palette = useMemo(() => avatarPalette(a), [a]);
  return <PixelSprite rows={rows} palette={palette} scale={scale} className={className} title={title} />;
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
