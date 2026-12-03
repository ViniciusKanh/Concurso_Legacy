import characters from '@/assets/sprites/characters.json';
import type { Palette } from './PixelSprite';

/** Oráculo (mago) — sprite fixo. O herói usa o compositor em camadas (avatarCompose.ts). */
export const WIZARD_ROWS = characters.wizard;
export const WIZARD_PALETTE: Palette = { K: '#f0c29a', Z: '#b9b4c8' };
