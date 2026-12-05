/**
 * Equivalência entre disciplinas de editais diferentes (D023), determinística e sem IA.
 * Ex.: "Língua Portuguesa" ≈ "Português"; "Noções de Direito Administrativo" ≈ "Direito Administrativo".
 * Usada para oferecer o reaproveitamento de um curso já gerado em outro concurso (sem gastar tokens).
 */

const STOP = new Set([
  'a',
  'o',
  'as',
  'os',
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'na',
  'no',
  'nas',
  'nos',
  'para',
  'com',
  'nocoes',
  'nocao',
  'conhecimentos',
  'conhecimento',
  'basicos',
  'basicas',
  'basico',
  'basica',
  'gerais',
  'geral',
  'elementos',
  'fundamentos',
  'introducao',
  'topicos',
  'estudo',
]);

/** Sinônimos frequentes em editais, reduzidos a um termo canônico. */
const ALIASES: Array<[RegExp, string]> = [
  [/\blingua portuguesa\b|\bportugues\b|\bgramatica\b/g, 'portugues'],
  [/\braciocinio logico( matematico)?\b|\blogica\b/g, 'raciocinio_logico'],
  [/\bmatematica( basica| financeira)?\b/g, 'matematica'],
  [/\binformatica\b|\btecnologia da informacao\b|\bti\b/g, 'informatica'],
  [/\blingua inglesa\b|\bingles\b/g, 'ingles'],
  [/\bconstitucional\b/g, 'constitucional'],
  [/\badministrativo\b/g, 'administrativo'],
];

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function significantTokens(s: string): Set<string> {
  let t = normalizeText(s);
  for (const [re, canon] of ALIASES) t = t.replace(re, canon);
  return new Set(t.split(' ').filter((w) => w.length > 1 && !STOP.has(w)));
}

/** Similaridade de Jaccard entre conjuntos de termos significativos (0–1). */
export function tokenSimilarity(a: string, b: string): number {
  const A = significantTokens(a);
  const B = significantTokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Conservador: na dúvida, não oferece (ex.: "Direito do Trabalho" ≠ "Direito Processual do Trabalho"). */
export const SUBJECT_MATCH_MIN = 0.75;

export function sameSubject(a: string, b: string): boolean {
  return tokenSimilarity(a, b) >= SUBJECT_MATCH_MIN;
}

/** Um tópico do edital-alvo é coberto quando algum tópico do curso de origem tem ao menos metade dos termos em comum. */
export function topicCovered(target: string, sourceTopics: string[]): boolean {
  const T = significantTokens(target);
  if (!T.size) return true;
  return sourceTopics.some((s) => {
    const S = significantTokens(s);
    let inter = 0;
    for (const x of T) if (S.has(x)) inter++;
    return inter / T.size >= 0.5 || tokenSimilarity(target, s) >= 0.5;
  });
}

/** Cobertura do programa-alvo pelo curso de origem: tópicos cobertos e os que faltam. */
export function topicCoverage(targetTopics: string[], sourceTopics: string[]) {
  const missing = targetTopics.filter((t) => !topicCovered(t, sourceTopics));
  return {
    covered: targetTopics.length - missing.length,
    total: targetTopics.length,
    ratio: targetTopics.length ? (targetTopics.length - missing.length) / targetTopics.length : 1,
    missing,
  };
}
