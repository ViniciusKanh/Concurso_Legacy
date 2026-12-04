import { useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ErrorEventDto, ReportDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { ParchmentCard } from '@/components/ui/Panel';
import { EmptyState, ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { Select } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { REPORT_LABEL } from '@/features/system/ReportButton';

const STATUS_LABEL: Record<
  ReportDto['status'],
  { label: string; tone: 'warning' | 'danger' | 'info' | 'success' }
> = {
  open: { label: 'Aberto', tone: 'warning' },
  confirmed: { label: 'Erro confirmado', tone: 'danger' },
  rejected: { label: 'Rejeitado', tone: 'info' },
  resolved: { label: 'Resolvido', tone: 'success' },
};
const L = 'ABCDE';
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR');

function ReportItem({ r }: { r: ReportDto }) {
  const qc = useQueryClient();
  const toast = useToast();
  const act = useMutation({
    mutationFn: (b: { action: string; correctIndex?: number }) =>
      api<ReportDto>(`/api/admin/reports/${r.id}`, { body: b }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'reports'] });
      toast.push('success', 'Relato atualizado.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const st = STATUS_LABEL[r.status];
  return (
    <li className="border-2 border-parchment-3 bg-paper-soft p-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
        <StatusBadge tone="ai">{REPORT_LABEL[r.category]}</StatusBadge>
        {r.questionStatus === 'suspended' ? <StatusBadge tone="danger">Questão suspensa</StatusBadge> : null}
        <span className="ml-auto text-xs text-ink-soft">
          {when(r.createdAt)} · {r.reporterEmail ?? 'conta excluída'}
        </span>
      </div>
      <p className="mt-1 font-display font-bold">
        {r.targetType === 'lesson' ? (
          <Link className="underline" to={`/app/academia/aula/${r.targetId}`}>
            {r.title}
          </Link>
        ) : (
          r.title
        )}
      </p>
      <p className="mt-1 text-sm">“{r.message}”</p>
      {r.review ? (
        <div className="mt-2 border-l-4 border-violet bg-[#efe6ff] p-2 text-sm">
          <strong>Revisor ({r.review.confidence}):</strong> {r.review.verdict}
          {r.review.correctIndex !== null ? ` — alternativa ${L[r.review.correctIndex]}` : ''}.{' '}
          {r.review.explanation}
        </div>
      ) : r.reviewError ? (
        <p className="mt-2 text-xs text-ink-soft">Revisor indisponível: {r.reviewError}</p>
      ) : null}
      {r.status !== 'resolved' && r.status !== 'rejected' ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {r.review?.correctIndex != null ? (
            <PixelButton
              size="sm"
              icon="check"
              loading={act.isPending}
              onClick={() => act.mutate({ action: 'set_answer', correctIndex: r.review!.correctIndex! })}
            >
              Corrigir gabarito para {L[r.review.correctIndex]}
            </PixelButton>
          ) : null}
          {r.questionStatus === 'suspended' ? (
            <PixelButton
              size="sm"
              variant="secondary"
              loading={act.isPending}
              onClick={() => act.mutate({ action: 'reactivate' })}
            >
              Reativar questão
            </PixelButton>
          ) : null}
          <PixelButton
            size="sm"
            variant="secondary"
            loading={act.isPending}
            onClick={() => act.mutate({ action: 'resolve' })}
          >
            Marcar resolvido
          </PixelButton>
          <PixelButton
            size="sm"
            variant="ghost"
            loading={act.isPending}
            onClick={() => act.mutate({ action: 'reject' })}
          >
            Rejeitar
          </PixelButton>
        </div>
      ) : null}
    </li>
  );
}

/** Fila de "Reportar erro" com o parecer do Revisor. */
export function ReportsPanel() {
  const [status, setStatus] = useState('open');
  const q = useQuery({
    queryKey: ['admin', 'reports', status],
    queryFn: () => api<ReportDto[]>(`/api/admin/reports${status ? `?status=${status}` : ''}`),
  });
  return (
    <ParchmentCard
      title="Relatos de erro"
      icon="flag"
      ribbon="ruby"
      action={
        <Select aria-label="Filtrar por situação" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="open">Abertos</option>
          <option value="confirmed">Erros confirmados</option>
          <option value="rejected">Rejeitados</option>
          <option value="resolved">Resolvidos</option>
          <option value="">Todos</option>
        </Select>
      }
    >
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError || !q.data ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState
          tone="parchment"
          icon="check"
          title="Nenhum relato aqui"
          description="Quando alguém reportar um erro em aula ou questão, ele aparece nesta fila."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {q.data.map((r) => (
            <ReportItem key={r.id} r={r} />
          ))}
        </ul>
      )}
    </ParchmentCard>
  );
}

/** Monitoramento: erros do servidor e do navegador agrupados (sem dados pessoais). */
export function MonitoringPanel() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['admin', 'errors'],
    queryFn: () => api<ErrorEventDto[]>('/api/admin/errors'),
  });
  const resolve = useMutation({
    mutationFn: (fp: string) => api(`/api/admin/errors/${fp}/resolve`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'errors'] }),
  });
  return (
    <ParchmentCard title="Monitoramento de erros" icon="warning" ribbon="ruby">
      <p className="mb-2 text-sm text-ink-soft">
        Erros inesperados (5xx) do servidor e falhas no navegador, agrupados pela assinatura. Um alerta por
        e-mail vai para o contato da plataforma no máximo 1 vez por hora por erro. Os logs completos ficam na
        Vercel (Project › Logs).
      </p>
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError || !q.data ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState
          tone="parchment"
          icon="check"
          title="Nenhum erro em aberto"
          description="O reino está tranquilo."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {q.data.map((e) => (
            <li
              key={e.fingerprint}
              className="flex flex-wrap items-start gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
            >
              <StatusBadge tone={e.source === 'server' ? 'danger' : 'warning'}>
                {e.source === 'server' ? 'Servidor' : 'Navegador'}
              </StatusBadge>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs break-all">{e.route}</p>
                <p className="text-sm">
                  <strong>{e.code}</strong>: {e.message}
                </p>
                <p className="text-xs text-ink-soft">
                  {e.count}× · primeiro {when(e.firstAt)} · último {when(e.lastAt)}
                </p>
              </div>
              <PixelButton
                size="sm"
                variant="secondary"
                loading={resolve.isPending}
                onClick={() => resolve.mutate(e.fingerprint)}
              >
                Resolvido
              </PixelButton>
            </li>
          ))}
        </ul>
      )}
    </ParchmentCard>
  );
}
