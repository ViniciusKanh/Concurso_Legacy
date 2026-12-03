import characters from '@/assets/sprites/characters.json';
import type { AvatarConfig } from '@shared/schemas/profile';
import type { Palette } from './PixelSprite';

export const HERO_ROWS = characters.hero;
export const WIZARD_ROWS = characters.wizard;

/** Paletas do avatar (personalização cosmética — não altera notas ou progresso). */
export const SKIN: Record<AvatarConfig['skin'], [string, string]> = {
  clara: ['#f6d3b3', '#d9a787'],
  media: ['#f0c29a', '#c98f68'],
  morena: ['#c98e62', '#9c6741'],
  escura: ['#8d5a3b', '#653c26'],
};
export const HAIR: Record<AvatarConfig['hair'], [string, string]> = {
  castanho: ['#7a4a24', '#4e2d14'],
  preto: ['#2f2638', '#17111f'],
  loiro: ['#e2b84f', '#a8822a'],
  ruivo: ['#c0562c', '#83351a'],
  grisalho: ['#bdbdc8', '#83838f'],
};
export const CAPE: Record<AvatarConfig['cape'], [string, string]> = {
  rubi: ['#D96C68', '#9c3b3b'],
  safira: ['#75A9DF', '#3f6fa8'],
  esmeralda: ['#65B987', '#2f7d55'],
  ametista: ['#A48CD9', '#6b4fb0'],
};

export const SKIN_LABEL: Record<AvatarConfig['skin'], string> = {
  clara: 'Clara',
  media: 'Média',
  morena: 'Morena',
  escura: 'Escura',
};
export const HAIR_LABEL: Record<AvatarConfig['hair'], string> = {
  castanho: 'Castanho',
  preto: 'Preto',
  loiro: 'Loiro',
  ruivo: 'Ruivo',
  grisalho: 'Grisalho',
};
export const CAPE_LABEL: Record<AvatarConfig['cape'], string> = {
  rubi: 'Rubi',
  safira: 'Safira',
  esmeralda: 'Esmeralda',
  ametista: 'Ametista',
};

export function heroPalette(a: AvatarConfig): Palette {
  return {
    K: SKIN[a.skin][0],
    k: SKIN[a.skin][1],
    H: HAIR[a.hair][0],
    h: HAIR[a.hair][1],
    C: CAPE[a.cape][0],
    c: CAPE[a.cape][1],
    n: '#8a5a2b',
    N: '#5c3a1a',
  };
}

export const WIZARD_PALETTE: Palette = { K: '#f0c29a', Z: '#b9b4c8' };
