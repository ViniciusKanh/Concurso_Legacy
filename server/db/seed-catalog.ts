import { achievements } from './schema.js';
import type { Db } from './client.js';

/**
 * Catálogo de conquistas (dados de referência, não dados de usuário).
 * Concessão somente por eventos reais e idempotentes — nenhuma é concedida nesta versão.
 */
export const ACHIEVEMENT_CATALOG = [
  {
    id: 'ach_primeira_aula',
    code: 'primeira_aula',
    title: 'Primeiro Pergaminho',
    description: 'Concluir a primeira aula.',
  },
  {
    id: 'ach_primeira_avaliacao',
    code: 'primeira_avaliacao',
    title: 'Batismo na Arena',
    description: 'Concluir a primeira avaliação.',
  },
  {
    id: 'ach_modulo_completo',
    code: 'modulo_completo',
    title: 'Mestre do Módulo',
    description: 'Concluir todas as aulas e a avaliação de um módulo.',
  },
] as const;

export async function seedCatalog(db: Db): Promise<void> {
  for (const a of ACHIEVEMENT_CATALOG) {
    await db
      .insert(achievements)
      .values({ ...a, rulesJson: '{}' })
      .onConflictDoNothing();
  }
}
