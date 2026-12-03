import type { AvatarConfig } from '@shared/domain/avatar';
import { photoUrl } from '@/lib/photo';
import { cn } from '@/lib/cn';
import { HeroSprite } from './HeroSprite';

/** Retrato do jogador: foto (se escolhida e enviada) ou avatar em pixel art. */
export function HeroPortrait({
  avatar,
  display,
  photoVersion,
  size,
  spriteScale,
  className,
  label,
}: {
  avatar: AvatarConfig | null | undefined;
  display: 'avatar' | 'photo' | undefined;
  photoVersion: string | null | undefined;
  size: number;
  spriteScale: number;
  className?: string;
  label?: string;
}) {
  const url = display === 'photo' ? photoUrl(photoVersion ?? null) : null;
  return (
    <div
      className={cn('flex items-end justify-center overflow-hidden bg-surface-2', className)}
      style={{ width: size, height: size }}
    >
      {url ? (
        <img
          src={url}
          alt={label ?? 'Foto do herói'}
          width={size}
          height={size}
          className="h-full w-full object-cover"
        />
      ) : (
        <HeroSprite avatar={avatar} scale={spriteScale} title={label} />
      )}
    </div>
  );
}
