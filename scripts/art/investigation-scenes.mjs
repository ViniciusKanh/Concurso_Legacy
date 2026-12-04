/**
 * Gera as cenas vetoriais do tema Investigação Clássica (arte original, sem insígnias, logotipos ou textos
 * institucionais). Uso: node scripts/art/investigation-scenes.mjs → src/assets/scenes/inv-*.svg
 */
import { writeFileSync } from 'node:fs';

const OUT = 'src/assets/scenes';
const W = 960;
const H = 400;
const P = {
  bg: '#101820',
  wall: '#1C2932',
  wall2: '#22333d',
  wood: '#4a3424',
  wood2: '#5c4130',
  woodDark: '#2e2016',
  paper: '#EAD9B7',
  paper2: '#d9c49b',
  paperDark: '#b89c6e',
  brass: '#D4A85E',
  brassDark: '#80643C',
  red: '#852D32',
  redLight: '#b34a4d',
  green: '#28563E',
  greenLight: '#3d7a59',
  metal: '#55666e',
  metal2: '#3b4a52',
  ink: '#25221D',
  light: '#f8d796',
};
const svg = (body, defs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice">` +
  `<defs>${defs}</defs>${body}</svg>\n`;
const r = (x, y, w, h, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
// Pseudo-aleatório determinístico (arte estável entre gerações).
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const glow = `<radialGradient id="lamp" cx="0.5" cy="0" r="0.9"><stop offset="0" stop-color="${P.light}" stop-opacity="0.55"/><stop offset="1" stop-color="${P.light}" stop-opacity="0"/></radialGradient>
<linearGradient id="wallg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.wall2}"/><stop offset="1" stop-color="${P.bg}"/></linearGradient>
<linearGradient id="deskg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.wood2}"/><stop offset="1" stop-color="${P.woodDark}"/></linearGradient>
<linearGradient id="vign" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.45"/><stop offset="0.3" stop-color="#000" stop-opacity="0"/><stop offset="0.7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></linearGradient>`;

function panels() {
  let s = r(0, 0, W, H, 'url(#wallg)');
  for (let x = 0; x < W; x += 48) s += r(x, 0, 2, 290, '#0e161c', 'opacity="0.6"');
  return s;
}
function blinds(x, y, w, h) {
  let s = r(x - 6, y - 6, w + 12, h + 12, P.woodDark) + r(x, y, w, h, '#3d5562');
  for (let i = 0; i < h; i += 9) s += r(x, y + i, w, 5, '#c9b58a', 'opacity="0.55"');
  s += `<polygon points="${x},${y + h} ${x + w},${y + h} ${x + w + 220},${y + h + 260} ${x - 60},${y + h + 260}" fill="${P.light}" opacity="0.06"/>`;
  return s;
}
function lamp(x, y) {
  return (
    `<ellipse cx="${x + 40}" cy="${y + 120}" rx="190" ry="120" fill="url(#lamp)"/>` +
    r(x + 34, y + 30, 8, 80, P.brassDark) +
    `<path d="M${x} ${y + 30} Q${x + 38} ${y - 6} ${x + 78} ${y + 30} Z" fill="${P.green}" stroke="${P.brass}" stroke-width="3"/>` +
    r(x + 10, y + 108, 58, 10, P.brass, 'rx="3"')
  );
}
function folder(x, y, w, h, color = P.paper2, tilt = 0) {
  return (
    `<g transform="rotate(${tilt} ${x + w / 2} ${y + h / 2})">` +
    r(x + 10, y - 8, 46, 12, color, 'rx="2"') +
    r(x, y, w, h, color, `stroke="${P.paperDark}" stroke-width="2"`) +
    r(x + 14, y + 14, w * 0.45, 4, P.ink, 'opacity="0.35"') +
    r(x + 14, y + 24, w * 0.3, 4, P.ink, 'opacity="0.25"') +
    `</g>`
  );
}
function typewriter(x, y) {
  let s = r(x, y + 40, 200, 70, '#22262a', 'rx="10"') + r(x + 20, y + 20, 160, 30, '#2e3338', 'rx="6"');
  s += r(x + 40, y - 40, 120, 64, P.paper, 'opacity="0.95"');
  for (let i = 0; i < 4; i++) s += r(x + 52, y - 28 + i * 10, 60 + rnd() * 30, 3, P.ink, 'opacity="0.45"');
  s += r(x + 10, y + 16, 180, 10, P.metal, 'rx="5"');
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 9; k++)
      s += `<circle cx="${x + 30 + k * 18 + row * 4}" cy="${y + 62 + row * 14}" r="5" fill="${P.paper}" stroke="#111" stroke-width="1.5"/>`;
  return s;
}
function corkboard(x, y, w, h) {
  let s = r(x - 8, y - 8, w + 16, h + 16, P.woodDark) + r(x, y, w, h, '#8a6a43');
  for (let i = 0; i < 160; i++)
    s += `<circle cx="${x + rnd() * w}" cy="${y + rnd() * h}" r="1.4" fill="#6b4f30" opacity="0.6"/>`;
  const pins = [];
  for (let i = 0; i < 6; i++) {
    const px = x + 20 + (i % 3) * (w / 3) + rnd() * 20;
    const py = y + 18 + Math.floor(i / 3) * (h / 2) + rnd() * 10;
    const pw = 54 + rnd() * 20;
    const ph = 40 + rnd() * 24;
    s += `<g transform="rotate(${(rnd() - 0.5) * 10} ${px + pw / 2} ${py + ph / 2})">${r(px, py, pw, ph, i % 2 ? P.paper : '#cfc3a6')}${r(px + 8, py + 10, pw - 16, ph - 26, i % 2 ? '#a59a85' : P.paper2)}</g>`;
    pins.push([px + pw / 2, py + 4]);
  }
  s += `<polyline points="${pins.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${P.redLight}" stroke-width="2"/>`;
  for (const [px, py] of pins)
    s += `<circle cx="${px}" cy="${py}" r="5" fill="${P.red}" stroke="#2a0d0f" stroke-width="1.5"/>`;
  return s;
}
function mug(x, y) {
  return (
    r(x, y, 34, 40, '#e9e2d3', 'rx="4"') +
    `<path d="M${x + 34} ${y + 8} q16 0 16 14 q0 14 -16 14" fill="none" stroke="#e9e2d3" stroke-width="5"/>` +
    r(x + 4, y + 4, 26, 5, '#5a3b25')
  );
}

// 1) Mesa do investigador (substitui paisagem/forja/atendimento)
seed = 7;
writeFileSync(
  `${OUT}/inv-desk.svg`,
  svg(
    panels() +
      blinds(90, 40, 170, 150) +
      corkboard(560, 34, 330, 200) +
      r(0, 290, W, 110, 'url(#deskg)') +
      r(0, 286, W, 6, P.woodDark) +
      lamp(300, 170) +
      folder(40, 318, 170, 60, P.paper2, -4) +
      folder(70, 306, 170, 60, P.paper, 3) +
      typewriter(440, 228) +
      mug(700, 300) +
      folder(760, 320, 150, 54, '#c8b182', -2) +
      r(0, 0, W, H, 'url(#vign)'),
    glow,
  ),
);

// 2) Arquivo (substitui salão de estudos, atlas e biblioteca)
seed = 21;
let arch = r(0, 0, W, H, 'url(#wallg)');
for (let c = 0; c < 8; c++) {
  const x = 20 + c * 118;
  arch += r(x, 70, 108, 300, P.metal2) + r(x + 4, 74, 100, 292, P.metal);
  for (let d = 0; d < 4; d++) {
    const y = 84 + d * 70;
    arch +=
      r(x + 10, y, 88, 60, P.metal2, 'rx="2"') +
      r(x + 36, y + 8, 36, 14, P.paper) +
      r(x + 40, y + 12, 18 + rnd() * 10, 3, P.ink, 'opacity="0.5"');
    arch += r(x + 38, y + 36, 32, 8, P.brass, 'rx="3"');
  }
  arch += r(x + 10, 50, 40, 20, P.paperDark) + r(x + 54, 54, 34, 16, P.paper2);
}
arch +=
  `<ellipse cx="480" cy="0" rx="520" ry="260" fill="url(#lamp)" opacity="0.7"/>` +
  r(0, 370, W, 30, P.woodDark) +
  r(0, 0, W, H, 'url(#vign)');
writeFileSync(`${OUT}/inv-archive.svg`, svg(arch, glow));

// 3) Prédio genérico em sépia (substitui a cena de abertura; sem brasões ou inscrições)
seed = 33;
let bld = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3a33"/><stop offset="1" stop-color="#9c8763"/></linearGradient>`;
let b = r(0, 0, W, H, 'url(#sky)');
for (let i = 0; i < 14; i++)
  b += `<circle cx="${rnd() * W}" cy="${300 + rnd() * 40}" r="${30 + rnd() * 30}" fill="#2c2a22"/>`;
b +=
  r(250, 120, 460, 230, '#c9b48b') +
  `<polygon points="230,122 480,40 730,122" fill="#bba477" stroke="#6e5c3e" stroke-width="4"/>`;
b += r(230, 118, 500, 12, '#a8915f');
for (let i = 0; i < 8; i++)
  b +=
    r(272 + i * 56, 140, 22, 190, '#e0cfa8') +
    r(268 + i * 56, 136, 30, 8, '#a8915f') +
    r(268 + i * 56, 326, 30, 8, '#a8915f');
for (let s = 0; s < 4; s++)
  b += r(220 - s * 14, 334 + s * 12, 520 + s * 28, 12, s % 2 ? '#b19c72' : '#bfa97e');
b += r(0, 380, W, 20, '#2c2a22') + r(0, 0, W, H, 'url(#vign)');
writeFileSync(`${OUT}/inv-building.svg`, svg(b, bld + glow));

// 4) Quadro de evidências (substitui mapas decorativos)
seed = 45;
writeFileSync(
  `${OUT}/inv-corkboard.svg`,
  svg(r(0, 0, W, H, P.woodDark) + corkboard(20, 20, W - 40, H - 40) + r(0, 0, W, H, 'url(#vign)'), glow),
);
console.log('cenas geradas');
