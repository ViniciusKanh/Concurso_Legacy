/**
 * Simulação do Salão dos Mestres (D024): passeio, encontros e falas — 100% no cliente e determinística
 * dado o gerador aleatório. Nenhuma IA é chamada aqui: as falas vêm da persona já salva.
 * Coordenadas em % da área do salão (x: 0–100, y: 0–100 do piso).
 */

export interface SimAgent {
  id: string;
  lines: string[];
  x: number;
  y: number;
  tx: number;
  ty: number;
  mode: 'walk' | 'idle' | 'talk';
  /** Tique até o qual o modo atual dura (idle/talk) ou a próxima fala solo pode ocorrer. */
  until: number;
  cooldown: number;
  face: 1 | -1;
  step: 0 | 1;
  bubble: { text: string; from: number; to: number } | null;
  partner: string | null;
}

export const FLOOR = { minX: 7, maxX: 93, minY: 12, maxY: 92 };
const SPEED = 1.1; // % por tique
const MEET_DX = 11;
const MEET_DY = 9;
const TALK_TICKS = 34; // ~4,8 s com tique de 140 ms
const COOLDOWN_TICKS = 70;

export type Rng = () => number;

/** Gerador pseudoaleatório pequeno e determinístico (mulberry32). */
export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const between = (r: Rng, a: number, b: number) => a + r() * (b - a);
const pick = <T>(r: Rng, xs: T[]): T | null => (xs.length ? xs[Math.floor(r() * xs.length)]! : null);

/** Posições iniciais espalhadas em grade com variação, para não começarem sobrepostos. */
export function initialAgents(input: Array<{ id: string; lines: string[] }>, rng: Rng): SimAgent[] {
  const n = input.length;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * 2)));
  const rows = Math.max(1, Math.ceil(n / cols));
  return input.map((t, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = FLOOR.minX + ((c + 0.5) / cols) * (FLOOR.maxX - FLOOR.minX) + between(rng, -3, 3);
    const y = FLOOR.minY + ((r + 0.5) / rows) * (FLOOR.maxY - FLOOR.minY) + between(rng, -4, 4);
    return {
      id: t.id,
      lines: t.lines,
      x,
      y,
      tx: x,
      ty: y,
      mode: 'idle',
      until: Math.floor(between(rng, 5, 30)),
      cooldown: Math.floor(between(rng, 20, 60)),
      face: rng() > 0.5 ? 1 : -1,
      step: 0,
      bubble: null,
      partner: null,
    };
  });
}

/** Posição do herói do jogador (mesmo sistema de coordenadas) e com quem ele está conversando. */
export interface PlayerState {
  x: number;
  y: number;
  /** Mestre em diálogo com o jogador: fica parado, virado para ele. */
  engagedId: string | null;
}

/** Proporção altura/largura do piso em px: corrige a distância vertical (em %) para a horizontal. */
export const TALK_RANGE = 10;

export function distance(ax: number, ay: number, bx: number, by: number, aspect: number) {
  return Math.hypot(ax - bx, (ay - by) * aspect);
}

/** Mestre mais próximo dentro do alcance de conversa (ou nulo). */
export function nearestAgent(
  agents: SimAgent[],
  p: { x: number; y: number },
  aspect: number,
  range = TALK_RANGE,
) {
  let best: SimAgent | null = null;
  let bd = range;
  for (const a of agents) {
    const d = distance(a.x, a.y, p.x, p.y, aspect);
    if (d <= bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/** Avança um tique. Retorna um novo array (imutável para o React). */
export function stepAgents(
  agents: SimAgent[],
  tick: number,
  rng: Rng,
  player: PlayerState | null = null,
  aspect = 0.45,
): SimAgent[] {
  const next = agents.map((a) => ({ ...a }));
  for (const a of next) {
    if (a.bubble && tick >= a.bubble.to) a.bubble = null;
    // O jogador chegou perto (ou está conversando): o Mestre para e se vira para ele.
    if (player) {
      const near = distance(a.x, a.y, player.x, player.y, aspect) <= TALK_RANGE;
      if (player.engagedId === a.id || (near && a.mode !== 'talk')) {
        a.mode = 'idle';
        a.until = tick + 8;
        a.step = 0;
        a.tx = a.x;
        a.ty = a.y;
        if (Math.abs(player.x - a.x) > 0.5) a.face = player.x > a.x ? 1 : -1;
        if (player.engagedId === a.id) {
          a.bubble = null;
          a.partner = null;
        }
        continue;
      }
    }
    if (a.mode === 'talk') {
      if (tick >= a.until) {
        a.mode = 'idle';
        a.partner = null;
        a.until = tick + Math.floor(between(rng, 6, 20));
        a.cooldown = tick + COOLDOWN_TICKS;
      }
      continue;
    }
    if (a.mode === 'idle') {
      if (tick >= a.until) {
        a.mode = 'walk';
        a.tx = between(rng, FLOOR.minX, FLOOR.maxX);
        a.ty = between(rng, FLOOR.minY, FLOOR.maxY);
      } else if (!a.bubble && tick >= a.cooldown && rng() < 0.012) {
        // Fala solo ocasional (pensamento em voz alta).
        const line = pick(rng, a.lines);
        if (line) a.bubble = { text: line, from: tick, to: tick + 26 };
        a.cooldown = tick + COOLDOWN_TICKS;
      }
      continue;
    }
    // Andando.
    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const d = Math.hypot(dx, dy);
    if (d <= SPEED) {
      a.x = a.tx;
      a.y = a.ty;
      a.mode = 'idle';
      a.until = tick + Math.floor(between(rng, 10, 32));
    } else {
      a.x += (dx / d) * SPEED;
      a.y += (dy / d) * SPEED * 0.8;
      if (Math.abs(dx) > 0.3) a.face = dx > 0 ? 1 : -1;
      a.step = a.step ? 0 : 1;
    }
  }
  // Encontros: dois Mestres livres e próximos param e "conversam" com as próprias falas.
  for (let i = 0; i < next.length; i++) {
    const a = next[i]!;
    if (a.mode === 'talk' || tick < a.cooldown || a.id === player?.engagedId) continue;
    for (let j = i + 1; j < next.length; j++) {
      const b = next[j]!;
      if (b.mode === 'talk' || tick < b.cooldown || b.id === player?.engagedId) continue;
      if (Math.abs(a.x - b.x) > MEET_DX || Math.abs(a.y - b.y) > MEET_DY) continue;
      const la = pick(rng, a.lines);
      const lb = pick(rng, b.lines);
      if (!la || !lb) continue;
      a.mode = b.mode = 'talk';
      a.until = b.until = tick + TALK_TICKS;
      a.partner = b.id;
      b.partner = a.id;
      a.face = b.x >= a.x ? 1 : -1;
      b.face = a.x > b.x ? 1 : -1;
      a.step = b.step = 0;
      a.bubble = { text: la, from: tick, to: tick + 16 };
      b.bubble = { text: lb, from: tick + 14, to: tick + TALK_TICKS };
      break;
    }
  }
  return next;
}

/** Bolha visível neste tique? (a resposta do parceiro aparece com atraso). */
export const bubbleVisible = (a: SimAgent, tick: number) =>
  !!a.bubble && tick >= a.bubble.from && tick < a.bubble.to;

/** Passo do herói (teclado ou clique) em %/segundo convertido pelo tamanho real do piso. */
export function movePlayer(
  p: { x: number; y: number },
  dir: { dx: number; dy: number },
  dtMs: number,
  floorPx: { w: number; h: number },
  pxPerSecond = 190,
) {
  const len = Math.hypot(dir.dx, dir.dy);
  if (!len) return p;
  const vx = ((dir.dx / len) * pxPerSecond * dtMs) / 1000;
  const vy = ((dir.dy / len) * pxPerSecond * dtMs) / 1000;
  return {
    x: Math.min(FLOOR.maxX, Math.max(FLOOR.minX, p.x + (vx / floorPx.w) * 100)),
    y: Math.min(FLOOR.maxY, Math.max(FLOOR.minY, p.y + (vy / floorPx.h) * 100)),
  };
}
