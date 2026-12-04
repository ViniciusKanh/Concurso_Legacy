/** Consultas e ações da Central de Atendimento. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  ChangelogEntryDto,
  KbArticleDto,
  SupportOverviewDto,
  SupportStaffDto,
  TicketDetailDto,
  TicketSummaryDto,
} from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useToast } from '@/components/ui/Feedback';

export const skeys = {
  all: ['support'] as const,
  overview: ['support', 'overview'] as const,
  mine: ['support', 'mine'] as const,
  ticket: (id: string, staff: boolean) => ['support', 'ticket', staff ? 'staff' : 'me', id] as const,
  kb: (q: string) => ['support', 'kb', q] as const,
  article: (id: string) => ['support', 'article', id] as const,
  changelog: ['support', 'changelog'] as const,
  staff: (range: number) => ['support', 'staff', range] as const,
  staffList: (f: string) => ['support', 'staff-list', f] as const,
  adminKb: ['support', 'admin-kb'] as const,
};

export const useSupportOverview = () =>
  useQuery({ queryKey: skeys.overview, queryFn: () => api<SupportOverviewDto>('/api/support/overview') });
export const useMyTickets = () =>
  useQuery({ queryKey: skeys.mine, queryFn: () => api<TicketSummaryDto[]>('/api/support/tickets') });
export const useTicket = (id: string, staff = false) =>
  useQuery({
    queryKey: skeys.ticket(id, staff),
    queryFn: () =>
      api<TicketDetailDto>(staff ? `/api/admin/support/tickets/${id}` : `/api/support/tickets/${id}`),
    enabled: !!id,
  });
export const useKb = (q = '') =>
  useQuery({
    queryKey: skeys.kb(q),
    queryFn: () => api<KbArticleDto[]>(`/api/support/kb${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  });
export const useChangelog = () =>
  useQuery({
    queryKey: skeys.changelog,
    queryFn: () => api<ChangelogEntryDto[]>('/api/support/changelog'),
    staleTime: Infinity,
  });
export const useStaffOverview = (range: 7 | 30 | 90) =>
  useQuery({
    queryKey: skeys.staff(range),
    queryFn: () => api<SupportStaffDto>(`/api/admin/support/overview?range=${range}`),
    refetchInterval: 60_000,
  });

/** Mutação que invalida todos os dados de suporte e mostra o resultado em um aviso. */
export function useSupportAction<TIn, TOut>(
  fn: (input: TIn) => Promise<TOut>,
  success?: string | ((out: TOut) => string | null),
  onDone?: (out: TOut) => void,
) {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (out) => {
      void qc.invalidateQueries({ queryKey: skeys.all });
      const msg = typeof success === 'function' ? success(out) : success;
      if (msg) toast.push('success', msg);
      onDone?.(out);
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
}
