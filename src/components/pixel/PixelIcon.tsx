import icons from '@/assets/sprites/icons.json';
import { PixelSprite } from './PixelSprite';

export type IconName = keyof typeof icons;

interface PixelIconProps {
  name: IconName;
  /** Tamanho final em px (múltiplo de 16 recomendado: 16, 24, 32, 48). */
  size?: number;
  className?: string;
  /** Rótulo acessível; sem ele o ícone é decorativo. */
  label?: string;
}

export function PixelIcon({ name, size = 24, className, label }: PixelIconProps) {
  return (
    <PixelSprite
      rows={icons[name]}
      scale={size / 16}
      className={className ? `pixel-icon ${className}` : 'pixel-icon'}
      title={label}
    />
  );
}
