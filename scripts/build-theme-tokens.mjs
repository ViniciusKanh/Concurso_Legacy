/**
 * Gera src/styles/theme-tokens.css a partir de design/temas/design-tokens.json (fonte da verdade).
 * Uso: node scripts/build-theme-tokens.mjs  (tests/unit/appearance.test.ts confere a paridade).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const kebab = (s) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const fam = (arr) => arr.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(', ');

export function renderThemeTokens(tokens) {
  const out = [
    '/* GERADO por scripts/build-theme-tokens.mjs a partir de design/temas/design-tokens.json — não editar à mão. */',
  ];
  const sh = tokens.shared;
  const lines = [];
  for (const [k, v] of Object.entries(sh.spacing)) lines.push(`  --cl-space-${k}: ${v};`);
  for (const [k, v] of Object.entries(sh.layout)) lines.push(`  --cl-layout-${kebab(k)}: ${v};`);
  for (const [k, v] of Object.entries(sh.motion)) lines.push(`  --cl-motion-${kebab(k)}: ${v};`);
  lines.push(`  --cl-font-body: ${fam(sh.typography.body)};`);
  out.push(`:root {\n${lines.join('\n')}\n}`);
  for (const [id, t] of Object.entries(tokens.themes)) {
    const sel = id === tokens.defaultTheme ? `:root, [data-theme='${id}']` : `[data-theme='${id}']`;
    const l = [];
    for (const [k, v] of Object.entries(t.color)) l.push(`  --cl-${kebab(k)}: ${v};`);
    l.push(`  --cl-font-heading: ${fam(t.typography.heading)};`);
    l.push(`  --cl-font-mono: ${fam(t.typography.mono)};`);
    for (const k of ['radius', 'corner', 'borderWidth', 'shadow'])
      l.push(`  --cl-${kebab(k)}: ${t.decoration[k]};`);
    l.push(`  --cl-texture-opacity: ${t.decoration.textureOpacity};`);
    out.push(`${sel} {\n${l.join('\n')}\n}`);
  }
  return out.join('\n') + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const tokens = JSON.parse(readFileSync(`${root}design/temas/design-tokens.json`, 'utf8'));
  writeFileSync(`${root}src/styles/theme-tokens.css`, renderThemeTokens(tokens));
  console.log('src/styles/theme-tokens.css gerado');
}
