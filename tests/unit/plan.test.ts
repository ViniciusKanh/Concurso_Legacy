import { describe, expect, it } from 'vitest';
import { agendaFor, distribute } from '../../shared/domain/plan.js';

const S = [
  { id: 'a', name: 'Português', weight: 1, questions: 20, topics: 10 },
  { id: 'b', name: 'Dir. Administrativo', weight: 2, questions: 30, topics: 8 },
  { id: 'c', name: 'Informática', weight: null, questions: 10, topics: 5 },
];

describe('planejador', () => {
  it('distribui proporcionalmente e nunca passa da disponibilidade', () => {
    const p = distribute(S, 600);
    expect(p.reduce((a, s) => a + s.weeklyMinutes, 0)).toBeLessThanOrEqual(600);
    expect(p.find((s) => s.id === 'b')!.priority).toBe('Alta');
    expect(p.find((s) => s.id === 'c')!.priority).toBe('Baixa');
    expect(p.find((s) => s.id === 'b')!.weeklyMinutes).toBeGreaterThan(
      p.find((s) => s.id === 'a')!.weeklyMinutes,
    );
  });
  it('monta blocos de até 50 min somando exatamente o tempo do dia e roda as disciplinas', () => {
    const p = distribute(S, 600);
    const a = agendaFor(p, 130, 0);
    expect(a.map((b) => b.minutes)).toEqual([50, 50, 30]);
    expect(a.reduce((x, b) => x + b.minutes, 0)).toBe(130);
    expect(agendaFor(p, 130, 1)[0]!.subjectId).not.toBe(a[0]!.subjectId);
    expect(agendaFor(p, 0, 0)).toEqual([]);
    expect(agendaFor(p, 60, 0).map((b) => b.minutes)).toEqual([60]); // sobra < 15 min junta no último bloco
  });
});
