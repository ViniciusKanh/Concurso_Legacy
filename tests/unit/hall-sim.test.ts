import { describe, expect, it } from 'vitest';
import { FLOOR, initialAgents, seeded, stepAgents } from '../../src/features/tutors/hallSim.js';

const lines = ['Revise hoje.', 'Leia o edital.'];

describe('simulação do Salão dos Mestres', () => {
  it('é determinística e mantém os Mestres dentro do piso', () => {
    const run = () => {
      const rng = seeded(42);
      let a = initialAgents(
        ['a', 'b', 'c', 'd'].map((id) => ({ id, lines })),
        rng,
      );
      for (let t = 1; t <= 600; t++) a = stepAgents(a, t, rng);
      return a;
    };
    const x = run();
    expect(run()).toEqual(x);
    for (const g of x) {
      expect(g.x).toBeGreaterThanOrEqual(FLOOR.minX - 4);
      expect(g.x).toBeLessThanOrEqual(FLOOR.maxX + 4);
      expect(g.y).toBeGreaterThanOrEqual(FLOOR.minY - 5);
      expect(g.y).toBeLessThanOrEqual(FLOOR.maxY + 5);
    }
  });

  it('dois Mestres próximos param para conversar, de frente um para o outro', () => {
    const rng = seeded(1);
    const [a, b] = initialAgents(
      [
        { id: 'a', lines },
        { id: 'b', lines },
      ],
      rng,
    );
    const near = [
      { ...a!, x: 40, y: 50, cooldown: 0, mode: 'idle' as const, until: 999 },
      { ...b!, x: 45, y: 52, cooldown: 0, mode: 'idle' as const, until: 999 },
    ];
    const next = stepAgents(near, 10, rng);
    expect(next.map((g) => g.mode)).toEqual(['talk', 'talk']);
    expect(next[0]!.partner).toBe('b');
    expect(next[0]!.face).toBe(1);
    expect(next[1]!.face).toBe(-1);
    expect(next[0]!.bubble?.text).toBeTruthy();
    expect(next[1]!.bubble!.from).toBeGreaterThan(10);
  });
});

describe('herói no salão', () => {
  it('o Mestre perto do herói para e se vira para ele; o mais próximo é escolhido', async () => {
    const { nearestAgent, movePlayer } = await import('../../src/features/tutors/hallSim.js');
    const rng = seeded(3);
    const [a, b] = initialAgents(
      [
        { id: 'a', lines },
        { id: 'b', lines },
      ],
      rng,
    );
    const agents = [
      { ...a!, x: 30, y: 50, mode: 'walk' as const, tx: 80, ty: 50 },
      { ...b!, x: 80, y: 20 },
    ];
    const player = { x: 35, y: 50, engagedId: null };
    const next = stepAgents(agents, 1, rng, player, 0.45);
    expect(next[0]!.mode).toBe('idle');
    expect(next[0]!.x).toBe(30);
    expect(next[0]!.face).toBe(1);
    expect(nearestAgent(next, player, 0.45)?.id).toBe('a');
    const moved = movePlayer({ x: 50, y: 50 }, { dx: 1, dy: 0 }, 1000, { w: 1000, h: 400 }, 100);
    expect(moved.x).toBeCloseTo(60);
    expect(movePlayer({ x: 99, y: 50 }, { dx: 1, dy: 0 }, 1000, { w: 100, h: 100 }).x).toBe(FLOOR.maxX);
  });
});
