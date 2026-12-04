/**
 * Controlador central de aparência (D022).
 * - Aplica as preferências como atributos no <html> (data-theme, data-density, data-font-scale, data-font-mode,
 *   data-contrast, data-textures, data-animations, data-reduced-motion); o CSS reage sem remontar a árvore.
 * - Persistência: conta do usuário (PATCH /api/profile/appearance). localStorage é só cache por conta, para
 *   aplicar antes do primeiro paint (public/theme-boot.js) — nunca a fonte da verdade.
 * - Prévia: aplica temporariamente, sem salvar; enquanto ativa, a sincronização com o servidor não sobrescreve.
 */
import { useEffect, useSyncExternalStore } from 'react';
import {
  appearanceAttributes,
  DEFAULT_APPEARANCE,
  parseAppearance,
  type Appearance,
  type ThemeId,
} from '@shared/schemas/appearance';

export { appearanceAttributes };

const CACHE_PREFIX = 'cl.appearance.v1:';
const LAST_KEY = `${CACHE_PREFIX}last`;
const THEME_COLOR: Record<ThemeId, string> = { 'reino-legacy': '#171A2C', investigacao: '#101820' };

let previewActive = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function applyAppearance(a: Appearance, root: HTMLElement = document.documentElement) {
  const attrs = appearanceAttributes(a);
  for (const [k, v] of Object.entries(attrs)) root.dataset[k] = v;
  if (root === document.documentElement) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[a.theme]);
    emit();
  }
}

/** Tema aplicado no documento agora (inclui prévia). */
export function currentTheme(): ThemeId {
  return document.documentElement.dataset.theme === 'investigacao' ? 'investigacao' : 'reino-legacy';
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tema ativo para componentes (assets temáticos, rótulos decorativos). */
export function useTheme(): ThemeId {
  return useSyncExternalStore(subscribe, currentTheme, () => 'reino-legacy');
}

// ---------------- Cache local (por conta) ----------------
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // armazenamento bloqueado (modo privado, política do navegador)
  }
}

export function cacheAppearance(userId: string, a: Appearance) {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(CACHE_PREFIX + userId, JSON.stringify(a));
    s.setItem(LAST_KEY, JSON.stringify({ u: userId, a }));
  } catch {
    /* cota cheia ou bloqueado: segue sem cache */
  }
}

export function readCachedAppearance(userId: string): Appearance | null {
  const s = storage();
  if (!s) return null;
  try {
    return parseAppearance(JSON.parse(s.getItem(CACHE_PREFIX + userId) ?? 'null'));
  } catch {
    return null;
  }
}

/** Saída da conta: remove o vínculo "última conta" e volta ao padrão (as preferências seguem salvas na conta). */
export function resetAppearanceOnLogout() {
  previewActive = false;
  const s = storage();
  try {
    s?.removeItem(LAST_KEY);
  } catch {
    /* ignorado */
  }
  applyAppearance(DEFAULT_APPEARANCE);
}

// ---------------- Prévia ----------------
export function startPreview(a: Appearance) {
  previewActive = true;
  applyAppearance(a);
}
export function endPreview(restore: Appearance) {
  previewActive = false;
  applyAppearance(restore);
}
export const isPreviewActive = () => previewActive;

/**
 * Sincroniza a aparência da conta autenticada: aplica e guarda em cache. Ignora respostas de outra conta
 * (o perfil é da sessão atual) e não interfere numa prévia aberta.
 */
export function useAppearanceSync(userId: string | null | undefined, a: Appearance | undefined) {
  useEffect(() => {
    if (!userId) return;
    if (!a) {
      const cached = readCachedAppearance(userId);
      if (cached && !previewActive) applyAppearance(cached);
      return;
    }
    if (!previewActive) applyAppearance(a);
    cacheAppearance(userId, a);
  }, [userId, a]);
}
