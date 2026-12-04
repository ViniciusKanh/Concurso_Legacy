/**
 * Preferências de aparência v1 (design/temas/appearance.schema.json). Validadas no cliente e no servidor.
 * Valores padrão: design/temas/appearance.defaults.json.
 */
import { z } from 'zod';

export const THEMES = ['reino-legacy', 'investigacao'] as const;
export type ThemeId = (typeof THEMES)[number];
export const THEME_LABEL: Record<ThemeId, string> = {
  'reino-legacy': 'Reino Legacy',
  investigacao: 'Investigação Clássica',
};

export const appearanceSchema = z
  .object({
    version: z.literal(1),
    theme: z.enum(THEMES),
    contrast: z.enum(['standard', 'high']),
    density: z.enum(['comfortable', 'compact']),
    fontScale: z.enum(['small', 'normal', 'large', 'extraLarge']),
    fontMode: z.enum(['thematic', 'readable']),
    volume: z.number().int().min(0).max(100),
    textures: z.boolean(),
    animations: z.boolean(),
    reducedMotion: z.boolean(),
    ambientSound: z.boolean(),
  })
  .strict();
export type Appearance = z.infer<typeof appearanceSchema>;

export const DEFAULT_APPEARANCE: Appearance = {
  version: 1,
  theme: 'reino-legacy',
  contrast: 'standard',
  density: 'comfortable',
  fontScale: 'normal',
  textures: true,
  animations: true,
  reducedMotion: false,
  ambientSound: false,
  volume: 40,
  fontMode: 'thematic',
};

/** Deriva a aparência de preferências antigas (v0.1–v0.6: motion, textSize, decorations, sound). */
export function appearanceFromLegacy(p: Record<string, unknown> | null | undefined): Appearance {
  const a: Appearance = { ...DEFAULT_APPEARANCE };
  if (!p) return a;
  if (p.textSize === 'large') a.fontScale = 'large';
  if (p.motion === 'reduced') a.reducedMotion = true;
  if (p.decorations === 'reduced') a.textures = false;
  return a;
}

/** Lê uma aparência possivelmente inválida/antiga (ex.: cache local), caindo para o padrão. */
export function parseAppearance(v: unknown): Appearance | null {
  const r = appearanceSchema.safeParse(v);
  return r.success ? r.data : null;
}

/** Atributos efetivos: alto contraste desliga a textura efetiva (sem apagar a preferência salva). */
export function appearanceAttributes(a: Appearance): Record<string, string> {
  return {
    theme: a.theme,
    density: a.density,
    fontScale: a.fontScale,
    fontMode: a.fontMode,
    contrast: a.contrast,
    textures: String(a.textures && a.contrast !== 'high'),
    animations: String(a.animations),
    reducedMotion: String(a.reducedMotion),
  };
}
