/**
 * Registro de assets por tema (D022). Cada chave semântica aponta para a arte de cada tema; os componentes
 * pedem a cena pela chave e recebem a do tema ativo, sem remontar a árvore ao alternar.
 * Arte do Investigação: vetorial e original (scripts/art/investigation-scenes.mjs), sem insígnias ou logotipos.
 */
import type { CSSProperties } from 'react';
import type { ThemeId } from '@shared/schemas/appearance';
import { useTheme } from './appearance';
import landscape from '@/assets/scenes/hud-landscape.png';
import study from '@/assets/scenes/study-hall.png';
import forge from '@/assets/scenes/forge.png';
import support from '@/assets/scenes/support-desk.png';
import atlas from '@/assets/scenes/atlas-hall.png';
import library from '@/assets/scenes/hud-library.png';
import login from '@/assets/scenes/login-scene.png';
import invDesk from '@/assets/scenes/inv-desk.svg';
import invArchive from '@/assets/scenes/inv-archive.svg';
import invBuilding from '@/assets/scenes/inv-building.svg';

export type SceneKey = 'landscape' | 'study' | 'forge' | 'support' | 'atlas' | 'library' | 'login';

export const SCENES: Record<SceneKey, Record<ThemeId, string>> = {
  landscape: { 'reino-legacy': landscape, investigacao: invDesk },
  study: { 'reino-legacy': study, investigacao: invArchive },
  forge: { 'reino-legacy': forge, investigacao: invDesk },
  support: { 'reino-legacy': support, investigacao: invDesk },
  atlas: { 'reino-legacy': atlas, investigacao: invArchive },
  library: { 'reino-legacy': library, investigacao: invArchive },
  login: { 'reino-legacy': login, investigacao: invBuilding },
};

export function sceneFor(key: SceneKey, theme: ThemeId) {
  return SCENES[key][theme];
}

/** URL da cena no tema ativo + renderização adequada (pixelada no Reino, suavizada no vetor). */
export function useScene(key: SceneKey): {
  url: string;
  rendering: CSSProperties['imageRendering'];
  pixel: boolean;
} {
  const theme = useTheme();
  const pixel = theme === 'reino-legacy';
  return { url: sceneFor(key, theme), rendering: pixel ? 'pixelated' : 'auto', pixel };
}
