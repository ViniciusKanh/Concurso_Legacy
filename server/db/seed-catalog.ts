import { achievements } from './schema.js';
import type { Db } from './client.js';

/**
 * Catálogo de conquistas (dados de referência, não dados de usuário).
 * Concessão somente por eventos reais e idempotentes (server/services/rewards.ts).
 * "metric" e "goal" ficam em rules_json para exibir o progresso de forma transparente.
 */
export const ACHIEVEMENT_CATALOG = [
  {
    code: 'guardiao_edital',
    title: 'Guardião do Edital',
    description: 'Aprovar o programa do edital no Arquivo Real.',
    metric: 'syllabus',
    goal: 1,
    icon: 'scroll',
  },
  {
    code: 'primeira_aula',
    title: 'Primeiro Pergaminho',
    description: 'Concluir a primeira aula.',
    metric: 'lessons',
    goal: 1,
    icon: 'books',
  },
  {
    code: 'dez_aulas',
    title: 'Estudioso Incansável',
    description: 'Concluir 10 aulas.',
    metric: 'lessons',
    goal: 10,
    icon: 'cap',
  },
  {
    code: 'primeira_avaliacao',
    title: 'Batismo na Arena',
    description: 'Concluir a primeira avaliação.',
    metric: 'assessments',
    goal: 1,
    icon: 'swords',
  },
  {
    code: 'mestre_dos_elementos',
    title: 'Mestre dos Elementos',
    description: 'Acertar 80% ou mais em uma avaliação de aula.',
    metric: 'lessonHigh',
    goal: 1,
    icon: 'star',
  },
  {
    code: 'gabarito_perfeito',
    title: 'Gabarito Perfeito',
    description: 'Acertar todas as questões de uma avaliação (mínimo 5).',
    metric: 'perfect',
    goal: 1,
    icon: 'crystal',
  },
  {
    code: 'modulo_completo',
    title: 'Mestre do Módulo',
    description: 'Concluir todas as aulas e avaliações de um módulo.',
    metric: 'modules',
    goal: 1,
    icon: 'castle',
  },
  {
    code: 'cem_questoes',
    title: '100 Questões',
    description: 'Responder 100 questões.',
    metric: 'answered',
    goal: 100,
    icon: 'target',
  },
  {
    code: 'primeiro_simulado',
    title: 'Prova de Fogo',
    description: 'Concluir o primeiro simulado.',
    metric: 'simulados',
    goal: 1,
    icon: 'hourglass',
  },
  {
    code: 'cacador_de_monstros',
    title: 'Caçador de Monstros',
    description: 'Derrotar 10 monstros do Bestiário (acertar questões que você tinha errado).',
    metric: 'defeated',
    goal: 10,
    icon: 'slime',
  },
  {
    code: 'revisor_dedicado',
    title: 'Memória de Dragão',
    description: 'Revisar 50 flashcards.',
    metric: 'reviews',
    goal: 50,
    icon: 'cycle',
  },
  {
    code: 'maratona_5',
    title: 'Maratona de Estudos',
    description: 'Estudar 5 dias seguidos.',
    metric: 'streak',
    goal: 5,
    icon: 'sun',
  },
] as const;

export type AchievementMetric = (typeof ACHIEVEMENT_CATALOG)[number]['metric'];

export async function seedCatalog(db: Db): Promise<void> {
  for (const a of ACHIEVEMENT_CATALOG) {
    const row = {
      code: a.code,
      title: a.title,
      description: a.description,
      rulesJson: JSON.stringify({ metric: a.metric, goal: a.goal, icon: a.icon }),
    };
    await db
      .insert(achievements)
      .values({ id: `ach_${a.code}`, ...row })
      .onConflictDoUpdate({ target: achievements.code, set: row });
  }
}
