import { useQuery } from '@tanstack/react-query';
import type { SyllabusDto } from '@shared/api';
import { api } from './api';

/** Programa (disciplinas e tópicos) aprovado do concurso principal; null se ainda não houver. */
export function useSyllabus() {
  return useQuery({
    queryKey: ['syllabus'] as const,
    queryFn: () => api<SyllabusDto | null>('/api/syllabus'),
  });
}

/** Link para o Oráculo com uma pergunta pronta (e disciplina em foco, se houver). */
export function oracleLink(question: string, subjectId?: string | null): string {
  const p = new URLSearchParams({ q: question });
  if (subjectId) p.set('d', subjectId);
  return `/app/oraculo?${p.toString()}`;
}
