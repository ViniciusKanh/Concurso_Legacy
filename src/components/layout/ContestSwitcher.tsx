/**
 * Seletor do concurso em estudo (D023). O concurso ativo (profiles.active_position_id) define Academia,
 * Planejador, Meu Dia, Arena, Bancas, Simulados e a Central; trocar aqui recarrega todos os dados da conta.
 * Usa <select> nativo: acessível por teclado e leitor de tela em qualquer dispositivo.
 */
import { useId } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useContests } from '@/lib/calendar';
import { keys } from '@/lib/session';
import { cn } from '@/lib/cn';
import { useToast } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';

export const contestLabel = (c: Pick<ContestSummary, 'agency' | 'positionName'>) =>
  `${c.agency} — ${c.positionName}`;

export function ContestSwitcher({ collapsed, onSwitched }: { collapsed?: boolean; onSwitched?: () => void }) {
  const id = useId();
  const qc = useQueryClient();
  const toast = useToast();
  const contests = useContests();
  const m = useMutation({
    mutationFn: (positionId: string) =>
      api<ContestSummary[]>(`/api/contests/positions/${positionId}/primary`, { method: 'POST' }),
    onSuccess: async (list) => {
      qc.setQueryData(keys.contests, list);
      // Tudo no app depende do concurso ativo: refaz as consultas (sem remontar a tela atual).
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
      const now = list.find((c) => c.isPrimary);
      if (now) toast.push('success', `Agora estudando para ${contestLabel(now)}.`);
      onSwitched?.();
    },
    onError: (e) => toast.push('error', `Não foi possível trocar o concurso: ${errorMessage(e)}`),
  });

  if (collapsed) return null;
  const list = (contests.data ?? []).filter((c) => c.status === 'active' || c.isPrimary);
  const active = list.find((c) => c.isPrimary);

  return (
    <div
      className="contest-switcher frame frame-sm frame-gold-night text-parchment"
      data-testid="seletor-concurso"
    >
      <p className="flex items-center gap-1.5 font-display text-xs font-bold text-gold">
        <PixelIcon name="scroll" size={16} />
        Concurso em estudo
      </p>
      {active ? (
        <p className="mt-0.5 text-xs leading-tight" data-testid="concurso-ativo">
          <span className="line-clamp-2 font-bold">{active.agency}</span>
          <span className="block truncate text-muted">{active.positionName}</span>
        </p>
      ) : null}
      {contests.isLoading ? (
        <p className="mt-1 text-xs text-muted">Carregando…</p>
      ) : contests.isError ? (
        <button type="button" className="mt-1 text-xs underline" onClick={() => contests.refetch()}>
          Erro ao carregar. Tentar de novo
        </button>
      ) : list.length === 0 ? (
        <Link to="/app/concursos" className="mt-1 block text-xs font-semibold text-gold-light underline">
          Cadastre seu primeiro concurso
        </Link>
      ) : (
        <>
          <label htmlFor={id} className="sr-only">
            Concurso em estudo
          </label>
          <select
            id={id}
            className={cn('pixel-input mt-1 w-full min-h-[44px] text-sm', m.isPending && 'opacity-60')}
            value={active?.positionId ?? ''}
            disabled={m.isPending || list.length < 2}
            aria-describedby={`${id}-hint`}
            onChange={(e) => e.target.value && m.mutate(e.target.value)}
          >
            {!active ? <option value="">Escolha um concurso</option> : null}
            {list.map((c) => (
              <option key={c.positionId} value={c.positionId}>
                {contestLabel(c)}
              </option>
            ))}
          </select>
          <p id={`${id}-hint`} className="mt-1 text-[0.7rem] leading-tight text-muted">
            {m.isPending
              ? 'Trocando de concurso…'
              : list.length < 2
                ? 'Cadastre outro concurso no Atlas para alternar.'
                : 'Muda aulas, plano, Meu Dia, Arena e simulados.'}
          </p>
        </>
      )}
    </div>
  );
}
