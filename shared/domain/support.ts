/** Regras compartilhadas da Central de Atendimento (rótulos, SLA e código do chamado). */
export const SUPPORT_CATEGORIES = ['aulas', 'plano', 'edital', 'conta', 'bug', 'outro'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<SupportCategory, string> = {
  aulas: 'Aulas e Conteúdo',
  plano: 'Plano de Estudos',
  edital: 'Edital e Concurso',
  conta: 'Conta e Acesso',
  bug: 'Erros e Bugs',
  outro: 'Outros',
};

export const SUPPORT_PRIORITIES = ['alta', 'media', 'baixa'] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];
export const PRIORITY_LABEL: Record<SupportPriority, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
};

export const SUPPORT_STATUSES = [
  'aberto',
  'em_atendimento',
  'aguardando_usuario',
  'resolvido',
  'cancelado',
] as const;
export type SupportStatus = (typeof SUPPORT_STATUSES)[number];
export const STATUS_LABEL: Record<SupportStatus, string> = {
  aberto: 'Aberto',
  em_atendimento: 'Em atendimento',
  aguardando_usuario: 'Aguardando resposta',
  resolvido: 'Resolvido',
  cancelado: 'Cancelado',
};

/** Metas de SLA (horas): primeira resposta e resolução, por prioridade. */
export const SLA_HOURS: Record<SupportPriority, { firstResponse: number; resolution: number }> = {
  alta: { firstResponse: 4, resolution: 24 },
  media: { firstResponse: 12, resolution: 72 },
  baixa: { firstResponse: 24, resolution: 120 },
};

export const ticketCode = (n: number) => `#CL-${String(n).padStart(5, '0')}`;

/**
 * Consumo do SLA de primeira resposta (0–1+): tempo decorrido até a resposta (ou até agora, se não respondido)
 * dividido pela meta. ≤ 1 = dentro do prazo.
 */
export function slaUsage(
  t: { priority: SupportPriority; createdAt: string; firstResponseAt: string | null },
  now = Date.now(),
) {
  const end = t.firstResponseAt ? Date.parse(t.firstResponseAt) : now;
  return (end - Date.parse(t.createdAt)) / (SLA_HOURS[t.priority].firstResponse * 3600_000);
}
