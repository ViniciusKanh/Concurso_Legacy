/**
 * Distribuição determinística do estudo (sugestão da v0.3; o plano adaptativo persistido chega na v0.4).
 * Regras: nunca ultrapassa a disponibilidade informada; proporcional a (questões × peso) do edital;
 * blocos de até 50 min; rodízio diário entre disciplinas.
 */
export interface PlanSubject {
  id: string;
  name: string;
  weight: number | null;
  questions: number | null;
  topics: number;
}
export interface PlannedSubject extends PlanSubject {
  share: number;
  weeklyMinutes: number;
  priority: 'Alta' | 'Média' | 'Baixa';
}
export interface AgendaBlock {
  subjectId: string;
  subjectName: string;
  minutes: number;
  kind: 'Teoria' | 'Exercícios' | 'Revisão';
}

export const BLOCK_MINUTES = 50;

export function distribute(subjects: PlanSubject[], weeklyMinutes: number): PlannedSubject[] {
  if (!subjects.length) return [];
  const raw = subjects.map((s) => Math.max(0.1, (s.questions ?? 1) * (s.weight ?? 1)));
  const total = raw.reduce((a, b) => a + b, 0);
  const ranked = [...raw].sort((a, b) => b - a);
  const cut1 = ranked[Math.floor((ranked.length - 1) / 3)]!;
  const cut2 = ranked[Math.floor(((ranked.length - 1) * 2) / 3)]!;
  // arredonda para baixo em múltiplos de 5 min: a soma nunca passa do disponível
  return subjects.map((s, i) => {
    const share = raw[i]! / total;
    return {
      ...s,
      share,
      weeklyMinutes: Math.floor((share * weeklyMinutes) / 5) * 5,
      priority: raw[i]! >= cut1 ? 'Alta' : raw[i]! >= cut2 ? 'Média' : 'Baixa',
    };
  });
}

/** Agenda de um dia: divide os minutos disponíveis em blocos e alterna disciplinas pela ordem de peso. */
export function agendaFor(planned: PlannedSubject[], minutesToday: number, dayNumber: number): AgendaBlock[] {
  if (!planned.length || minutesToday <= 0) return [];
  const order = [...planned].sort((a, b) => b.share - a.share);
  const blocks: number[] = [];
  let left = minutesToday;
  while (left > 0) {
    const m = Math.min(BLOCK_MINUTES, left);
    if (m < 15 && blocks.length) blocks[blocks.length - 1]! += m;
    else blocks.push(m);
    left -= m;
  }
  const kinds: AgendaBlock['kind'][] = ['Teoria', 'Exercícios', 'Revisão'];
  return blocks.map((m, i) => {
    const s = order[(dayNumber + i) % order.length]!;
    return { subjectId: s.id, subjectName: s.name, minutes: m, kind: kinds[i % kinds.length]! };
  });
}

export function fmtMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`) : `${r}min`;
}
