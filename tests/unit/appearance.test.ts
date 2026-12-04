import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  appearanceFromLegacy,
  appearanceSchema,
  appearanceAttributes,
  DEFAULT_APPEARANCE,
  parseAppearance,
} from '../../shared/schemas/appearance.js';
import { preferencesSchema } from '../../shared/schemas/profile.js';

// @ts-expect-error script .mjs sem tipos
import { renderThemeTokens } from '../../scripts/build-theme-tokens.mjs';

const defaults = JSON.parse(readFileSync('design/temas/appearance.defaults.json', 'utf8'));

describe('aparência (D022)', () => {
  it('padrão do código é idêntico ao appearance.defaults.json do pacote de design', () => {
    expect(DEFAULT_APPEARANCE).toEqual(defaults);
    expect(appearanceSchema.parse(defaults)).toEqual(defaults);
  });

  it('rejeita tema desconhecido, campos extras e volume fora da faixa', () => {
    expect(parseAppearance({ ...defaults, theme: 'cyberpunk' })).toBeNull();
    expect(parseAppearance({ ...defaults, extra: 1 })).toBeNull();
    expect(parseAppearance({ ...defaults, volume: 101 })).toBeNull();
    expect(parseAppearance('{"theme":"investigacao"}')).toBeNull();
    expect(parseAppearance(null)).toBeNull();
  });

  it('migra preferências antigas (texto ampliado, movimento reduzido, modo leitura)', () => {
    const a = appearanceFromLegacy({ textSize: 'large', motion: 'reduced', decorations: 'reduced' });
    expect(a).toMatchObject({
      theme: 'reino-legacy',
      fontScale: 'large',
      reducedMotion: true,
      textures: false,
    });
    const p = preferencesSchema.parse({
      sound: false,
      motion: 'system',
      textSize: 'normal',
      decorations: 'full',
    });
    expect(p.appearance).toEqual(DEFAULT_APPEARANCE);
  });

  it('aparência inválida salva é substituída pela migração, sem quebrar as preferências', () => {
    const p = preferencesSchema.parse({
      sound: false,
      motion: 'reduced',
      textSize: 'normal',
      decorations: 'full',
      appearance: { theme: 'x' },
    });
    expect(p.appearance.reducedMotion).toBe(true);
    expect(p.appearance.theme).toBe('reino-legacy');
  });

  it('alto contraste desliga a textura efetiva sem apagar a preferência', () => {
    const attrs = appearanceAttributes({ ...DEFAULT_APPEARANCE, contrast: 'high', textures: true });
    expect(attrs.textures).toBe('false');
    expect(attrs.contrast).toBe('high');
    expect(appearanceAttributes(DEFAULT_APPEARANCE)).toMatchObject({
      theme: 'reino-legacy',
      textures: 'true',
    });
  });

  it('theme-tokens.css está sincronizado com design-tokens.json (regere com npm run tokens:themes)', () => {
    const tokens = JSON.parse(readFileSync('design/temas/design-tokens.json', 'utf8'));
    expect(readFileSync('src/styles/theme-tokens.css', 'utf8')).toBe(renderThemeTokens(tokens));
  });

  it('theme-boot.js aceita só os valores do schema', () => {
    const boot = readFileSync('public/theme-boot.js', 'utf8');
    for (const v of ['reino-legacy', 'investigacao', 'compact', 'extraLarge', 'readable', 'high']) {
      expect(boot).toContain(`'${v}'`);
    }
  });
});
