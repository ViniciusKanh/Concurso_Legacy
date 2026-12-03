/**
 * Gera as molduras 9-slice em pixel art (SVG 16×16, slice 6) e a textura de pedra.
 * Uso: node scripts/generate-frames.mjs  → src/assets/frames/*.svg
 * Os arquivos gerados são versionados; regere ao alterar a paleta.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = 'src/assets/frames';
mkdirSync(OUT, { recursive: true });

const OUTLINE = '#1b1530';
const frames = {
  gold: { light: '#ffe29a', mid: '#E9B95E', dark: '#9a6b25', inner: OUTLINE, fill: '#252B42' },
  'gold-night': { light: '#ffe29a', mid: '#E9B95E', dark: '#9a6b25', inner: OUTLINE, fill: '#171A2C' },
  parchment: { light: '#e8c77e', mid: '#b8863b', dark: '#7a5122', inner: '#5c3a1a', fill: '#F3E7C9' },
  stone: { light: '#8a90a8', mid: '#5f6580', dark: '#3b4058', inner: OUTLINE, fill: '#252B42' },
  violet: { light: '#d7c8ff', mid: '#A48CD9', dark: '#6b4fb0', inner: OUTLINE, fill: '#2b2550' },
  'btn-green': { light: '#a9e8bf', mid: '#65B987', dark: '#2f7d55', inner: '#2f7d55', fill: '#4e9e6f' },
  'btn-blue': { light: '#b5d4f4', mid: '#75A9DF', dark: '#3f6fa8', inner: '#3f6fa8', fill: '#4f83bf' },
  'btn-violet': { light: '#d7c8ff', mid: '#A48CD9', dark: '#5a3f9e', inner: '#5a3f9e', fill: '#7b5cc4' },
  'btn-red': { light: '#f2b2ae', mid: '#D96C68', dark: '#8f3532', inner: '#8f3532', fill: '#b9504c' },
  'btn-gold': { light: '#fff0c4', mid: '#E9B95E', dark: '#9a6b25', inner: '#9a6b25', fill: '#d9a443' },
  'btn-ghost': { light: '#6d7390', mid: '#4a5070', dark: '#2c3048', inner: '#2c3048', fill: '#2e3552' },
};

function frameSvg(c) {
  const N = 16;
  const rects = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = Math.min(x, N - 1 - x);
      const dy = Math.min(y, N - 1 - y);
      if (dx + dy < 2) continue; // canto chanfrado (transparente)
      let ring = Math.min(dx, dy);
      if (dx + dy === 2) ring = 0; // contorno acompanha o chanfro
      let color;
      if (ring === 0) color = OUTLINE;
      else if (ring === 1)
        color = x + y < N - 1 ? c.light : c.dark; // bisel: luz no topo/esquerda
      else if (ring === 2) color = c.mid;
      else if (ring === 3) color = c.dark;
      else if (ring === 4) color = c.inner;
      else color = c.fill;
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">${rects.join('')}</svg>\n`;
}

for (const [name, c] of Object.entries(frames)) writeFileSync(`${OUT}/${name}.svg`, frameSvg(c));

// Textura discreta de pedra medieval (tile 32×32), usada apenas em fundos de moldura, nunca atrás de texto longo.
function stoneTile() {
  let s =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" shape-rendering="crispEdges">';
  s += '<rect width="32" height="32" fill="#1c2034"/>';
  const bricks = [
    [0, 0, 14, 7],
    [15, 0, 17, 7],
    [0, 8, 7, 7],
    [8, 8, 15, 7],
    [24, 8, 8, 7],
    [0, 16, 11, 7],
    [12, 16, 12, 7],
    [25, 16, 7, 7],
    [0, 24, 6, 8],
    [7, 24, 14, 8],
    [22, 24, 10, 8],
  ];
  bricks.forEach(([x, y, w, h], i) => {
    const fill = i % 3 === 0 ? '#22263c' : i % 3 === 1 ? '#20243a' : '#242940';
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    s += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="#2a2f48"/>`;
  });
  s += '</svg>\n';
  return s;
}
writeFileSync(`${OUT}/stone-tile.svg`, stoneTile());
console.info(`Molduras geradas em ${OUT}`);
