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
