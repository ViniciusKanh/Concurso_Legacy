/**
 * Calendário do concurso principal a partir de dados reais: datas extraídas do edital aprovado
 * (inscrições, prova) e a data da prova informada no cadastro. Nada é estimado.
 */
import { useQuery } from '@tanstack/react-query';
import type { ContestSummary, EditalDetailDto } from '@shared/api';
import { api } from './api';
import { keys } from './session';
import { useSyllabus } from './syllabus';

export interface CalendarEvent {
  key: string;
  label: string;
  date: string | null;
  page: number | null;
  /** Dias até a data (negativo = já passou); null sem data. */
  days: number | null;
}

const daysUntil = (civil: string) => {
  const t = new Date();
  const today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  const [y, m, d] = civil.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86400_000);
};

export function useContests() {
  return useQuery({ queryKey: keys.contests, queryFn: () => api<ContestSummary[]>('/api/contests') });
}

export function useEditalDetail(id: string | null | undefined) {
  return useQuery({
    queryKey: ['edital', id],
    queryFn: () => api<EditalDetailDto>(`/api/editais/${id}`),
    enabled: !!id,
  });
}

export function useContestCalendar() {
  const syl = useSyllabus();
  const contests = useContests();
  const detail = useEditalDetail(syl.data?.editalId);
  const primary = contests.data?.find((c) => c.isPrimary) ?? null;
  const x = detail.data?.extraction ?? null;
  const pos =
    x && detail.data?.approvedPositionIndex != null ? x.positions[detail.data.approvedPositionIndex] : null;
  const ev = (
    key: string,
    label: string,
    f: { value: string | null; page: number | null } | undefined | null,
  ): CalendarEvent => ({
    key,
    label,
    date: f?.value ?? null,
    page: f?.page ?? null,
    days: f?.value ? daysUntil(f.value) : null,
  });
  const exam = primary?.examDate
    ? { value: primary.examDate, page: null }
    : ((pos?.examDate?.value ? pos.examDate : x?.examDate) ?? null);
  const events: CalendarEvent[] = primary
    ? [
        ev('inscricoes-inicio', 'Início das inscrições', x?.registrationStart),
        ev('inscricoes', 'Fim das inscrições', x?.registrationEnd),
        ev('prova', 'Prova objetiva', exam),
      ]
    : [];
  return {
    loading: syl.isLoading || contests.isLoading || detail.isLoading,
    primary,
    contests: contests.data ?? [],
    extraction: x,
    position: pos,
    isCurrent: detail.data?.isCurrent ?? null,
    events,
  };
}
