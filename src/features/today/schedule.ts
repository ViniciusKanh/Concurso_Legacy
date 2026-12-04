/** Agenda do dia com horários (a partir do horário de início salvo) e situação real de cada bloco. */
import type { TodayDto } from '@shared/api';

export type Block = TodayDto['agenda'][number] & { start: number; end: number; done: boolean };
/** Pausa entre blocos (minutos). */
export const BREAK = 10;

export const hhmm = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/** Um bloco fica concluído quando o realizado do dia o cobre: aula concluída, 10 questões ou 10 revisões. */
export function schedule(d: TodayDto): Block[] {
  let t = toMin(d.studyStart);
  let lessons = d.done?.lessonsCompleted ?? 0;
  let questions = d.done?.questions ?? 0;
  let reviews = d.done?.reviews ?? 0;
  return d.agenda.map((b) => {
    let done = false;
    if (b.kind === 'Teoria' && lessons > 0) {
      done = true;
      lessons--;
    } else if (b.kind === 'Exercícios' && questions >= 10) {
      done = true;
      questions -= 10;
    } else if (b.kind === 'Revisão' && reviews >= 10) {
      done = true;
      reviews -= 10;
    }
    const blk = { ...b, start: t, end: t + b.minutes, done };
    t += b.minutes + BREAK;
    return blk;
  });
}
