import { describe, expect, it } from 'vitest';
import { levelFromXp, levelProgress, titleForLevel, xpForLevel } from '../../shared/domain/progression.js';
import { isPasswordValid, passwordChecks } from '../../shared/domain/password.js';
import { civilDateSchema, emailSchema } from '../../shared/schemas/common.js';
import { daysBetweenCivil, todayInTimezone } from '../../server/services/dashboard.js';

describe('progressão', () => {
  it('segue 100 × (L − 1)²', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(4)).toBe(900);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(899)).toBe(3);
    expect(levelFromXp(-50)).toBe(1);
  });
  it('razão dentro do nível', () => {
    expect(levelProgress(150).ratio).toBeCloseTo(50 / 300);
    expect(titleForLevel(1)).toBe('Aspirante do Reino');
    expect(titleForLevel(22)).toBe('Guardião do Conhecimento');
  });
});

describe('senha', () => {
  it('aplica requisitos', () => {
    expect(isPasswordValid('abcdefghij')).toBe(false);
    expect(isPasswordValid('abcdefghi1')).toBe(true);
    expect(isPasswordValid('1234567890')).toBe(false);
    expect(passwordChecks('a').find((c) => c.id === 'length')!.ok).toBe(false);
    expect(isPasswordValid('Ação1234567')).toBe(true);
  });
});

describe('validações', () => {
  it('normaliza e-mail', () => {
    expect(emailSchema.parse('  Ana@Exemplo.COM ')).toBe('ana@exemplo.com');
  });
  it('data civil', () => {
    expect(civilDateSchema.safeParse('2027-02-29').success).toBe(false);
    expect(civilDateSchema.safeParse('2028-02-29').success).toBe(true);
    expect(civilDateSchema.safeParse('16/03/2027').success).toBe(false);
  });
  it('dias entre datas civis e hoje no fuso', () => {
    expect(daysBetweenCivil('2026-12-03', '2027-01-02')).toBe(30);
    // 02:30 UTC de 4/12 ainda é 3/12 em São Paulo (UTC−3).
    expect(todayInTimezone('America/Sao_Paulo', new Date('2026-12-04T02:30:00Z'))).toBe('2026-12-03');
  });
});
