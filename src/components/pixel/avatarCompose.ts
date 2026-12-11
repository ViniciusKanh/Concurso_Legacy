import layers from '@/assets/sprites/avatar-layers.json';
import { EYE_COLORS, HAIR_COLORS, OUTFIT_COLORS, SKIN_TONES, type AvatarConfig } from '@shared/domain/avatar';
import type { Palette } from './PixelSprite';

type LayerName = keyof typeof layers;
const W = 32;
const H = 40;

/** Cores fixas de materiais (metal, ouro, madeira, couro, folhas, cristal, papel). */
const FIXED: Palette = {
  O: '#1b1530',
  x: '#ffffff',
  w: '#F3E7C9',
  W: '#cdb88a',
  g: '#E9B95E',
  G: '#9a6b25',
  y: '#ffe9a8',
  r: '#b5574f',
  q: '#f2a08f',
  b: '#9fd0f5',
  Y: '#eef1f8',
  M: '#a9afc4',
  m: '#6b7190',
  D: '#8a5a2b',
  d: '#5c3a1a',
  n: '#7a4a24',
  N: '#4e2d14',
  L: '#3d4166',
  l: '#272a46',
  f: '#65B987',
  F: '#2f7d55',
  c: '#7ff3ff',
  C: '#0a8fb0',
};

/** Ordem de desenho (de trás para a frente). */
export function avatarLayers(a: AvatarConfig): LayerName[] {
  const out: LayerName[] = [];
  if (a.cape && a.outfit !== 'mago') out.push('cape');
  out.push('body', `outfit_${a.outfit}` as LayerName, 'face', `hair_${a.hairStyle}` as LayerName);
  if (a.accessory !== 'nenhum') out.push(`acc_${a.accessory}` as LayerName);
  if (a.item !== 'nenhum') out.push(`item_${a.item}` as LayerName);
  return out;
}

export function avatarPalette(a: AvatarConfig): Palette {
  const [, K, k] = SKIN_TONES[a.skin];
  const [, Hh, h, j] = HAIR_COLORS[a.hairColor];
  const [, A, P, p] = OUTFIT_COLORS[a.primary];
  const [, T, S, s] = OUTFIT_COLORS[a.secondary];
  return { ...FIXED, K, k, H: Hh, h, j, E: EYE_COLORS[a.eyes][1], A, P, p, T, S, s };
}

/** Quadro de caminhada: 0 = parado; 1 = perna esquerda erguida; 2 = perna direita erguida. */
export type WalkFrame = 0 | 1 | 2;
const LEG_TOP = 31;

/** Ergue uma perna 1 px (colunas da metade esquerda ou direita, das linhas das pernas para baixo). */
function liftLeg(grid: string[][], frame: WalkFrame) {
  if (!frame) return;
  const [c0, c1] = frame === 1 ? [0, W / 2] : [W / 2, W];
  for (let r = LEG_TOP; r < H; r++)
    for (let c = c0; c < c1; c++) grid[r]![c] = r + 1 < H ? grid[r + 1]![c]! : '.';
}

/** Compõe as camadas e aplica contorno automático de 1 pixel (estilo 16 bits). */
export function composeAvatar(a: AvatarConfig, frame: WalkFrame = 0): string[] {
  const grid: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('.'));
  for (const name of avatarLayers(a)) {
    const rows = layers[name] as string[];
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) if (row[c] !== '.') grid[r]![c] = row[c]!;
    });
  }
  liftLeg(grid, frame);
  const out = grid.map((row) => row.slice());
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (grid[r]![c] !== '.') continue;
      const near =
        (grid[r - 1]?.[c] ?? '.') !== '.' ||
        (grid[r + 1]?.[c] ?? '.') !== '.' ||
        (grid[r]![c - 1] ?? '.') !== '.' ||
        (grid[r]![c + 1] ?? '.') !== '.';
      if (near) out[r]![c] = 'O';
    }
  }
  return out.map((row) => row.join(''));
}
