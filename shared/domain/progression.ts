/**
 * Progressão do herói (17_GAMIFICACAO.md): XP acumulado para atingir o nível L = 100 × (L − 1)².
 * Regra versionada: alterar exige nova versão e registro de decisão.
 */
export const PROGRESSION_RULE_VERSION = 'xp-level-v1';

export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 100 * (l - 1) ** 2;
}

export function levelFromXp(xp: number): number {
  const safe = Math.max(0, Math.floor(xp));
  return Math.floor(Math.sqrt(safe / 100)) + 1;
}

export interface LevelProgress {
  level: number;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  /** 0–1 dentro do nível atual. */
  ratio: number;
}

export function levelProgress(xp: number): LevelProgress {
  const safe = Math.max(0, Math.floor(xp));
  const level = levelFromXp(safe);
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const ratio = (safe - currentLevelXp) / (nextLevelXp - currentLevelXp);
  return { level, xp: safe, currentLevelXp, nextLevelXp, ratio: Math.min(1, Math.max(0, ratio)) };
}

/** Títulos temáticos por faixa de nível (cosméticos, não alteram notas). */
const TITLES: Array<[number, string]> = [
  [1, 'Aspirante do Reino'],
  [5, 'Escudeiro do Saber'],
  [10, 'Cavaleiro dos Editais'],
  [20, 'Guardião do Conhecimento'],
  [30, 'Mestre da Jornada'],
  [45, 'Lenda do Legado'],
];

export function titleForLevel(level: number): string {
  let title = TITLES[0]![1];
  for (const [min, t] of TITLES) if (level >= min) title = t;
  return title;
}
