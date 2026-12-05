import { describe, expect, it } from 'vitest';
import { sameSubject, tokenSimilarity, topicCoverage } from '../../shared/domain/subject-match.js';
import { lessonContentSchema, studioSchema } from '../../shared/schemas/academia.js';
import { LESSON, LESSON_V3, STUDIO } from '../fixtures/demo-ai.js';

describe('equivalência de disciplinas (D023)', () => {
  it.each([
    ['Língua Portuguesa', 'Português'],
    ['Noções de Direito Administrativo', 'Direito Administrativo'],
    ['Raciocínio Lógico-Matemático', 'Raciocínio Lógico'],
    ['Noções de Informática', 'Informática'],
    ['Conhecimentos Gerais de Direito Constitucional', 'Direito Constitucional'],
  ])('%s ≈ %s', (a, b) => expect(sameSubject(a, b)).toBe(true));

  it.each([
    ['Direito Administrativo', 'Direito Constitucional'],
    ['Direito do Trabalho', 'Direito Processual do Trabalho'],
    ['Matemática', 'Raciocínio Lógico'],
    ['Língua Portuguesa', 'Língua Inglesa'],
  ])('%s ≠ %s', (a, b) => expect(sameSubject(a, b)).toBe(false));

  it('similaridade é simétrica e ignora acentos', () => {
    expect(tokenSimilarity('Licitações', 'licitacoes')).toBe(1);
    expect(tokenSimilarity('a b', 'b a')).toBe(tokenSimilarity('b a', 'a b'));
  });

  it('cobertura aponta exatamente os tópicos sem correspondência', () => {
    const r = topicCoverage(
      ['Atos administrativos', 'Licitações e contratos', 'Improbidade administrativa'],
      ['Atos administrativos: elementos e atributos', 'Licitações'],
    );
    expect(r).toMatchObject({ covered: 2, total: 3, missing: ['Improbidade administrativa'] });
  });
});

describe('conteúdo da aula v3 e Estúdio', () => {
  it('aulas antigas (v2) continuam válidas, sem materiais do Estúdio', () => {
    const c = lessonContentSchema.parse(LESSON);
    expect(c.mindMap).toBeNull();
    expect(c.infographic).toBeNull();
    expect(c.sections.every((s) => s.checkpoint === null)).toBe(true);
  });

  it('aula v3 traz checkpoints, mapa mental e infográfico validados', () => {
    const c = lessonContentSchema.parse(LESSON_V3);
    expect(c.sections.filter((s) => s.checkpoint)).toHaveLength(4);
    expect(c.mindMap?.branches).toHaveLength(5);
    expect(c.infographic?.blocks.find((b) => b.kind === 'numero')?.value).toBe('5 anos');
    expect(c.mnemonics?.map((m) => m.name)).toEqual(['COFIFOMOB', 'PATI']);
  });

  it('descarta mapa mental e infográfico pobres demais em vez de quebrar a aula', () => {
    const c = lessonContentSchema.parse({
      ...LESSON,
      mindMap: { root: 'X', branches: [{ label: 'só um' }] },
      infographic: { title: 'T', headline: '', blocks: [{ kind: 'xyz', title: 'a', text: 'b' }] },
    });
    expect(c.mindMap).toBeNull();
    expect(c.infographic).toBeNull();
    expect(studioSchema.parse(STUDIO).checkpoints).toHaveLength(4);
  });
});
