import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary } from '@shared/api';
import { POSITION_LEVELS } from '@shared/schemas/contest';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';
import { ConfirmDialog } from '@/components/ui/Overlay';

function fmt(d: string | null) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

/** T15 — Meus Concursos: listar, definir principal e arquivar. */
export function ContestsPage() {
  useDocumentTitle('Atlas dos Concursos');
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: keys.contests, queryFn: () => api<ContestSummary[]>('/api/contests') });
  const [toArchive, setToArchive] = useState<ContestSummary | null>(null);

  const refresh = (data: ContestSummary[]) => {
    qc.setQueryData(keys.contests, data);
    qc.invalidateQueries({ queryKey: keys.dashboard });
  };
  const primary = useMutation({
    mutationFn: (positionId: string) =>
      api<ContestSummary[]>(`/api/contests/positions/${positionId}/primary`, { method: 'POST' }),
    onSuccess: (d) => {
      refresh(d);
      toast.push('success', 'Concurso principal atualizado.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const archive = useMutation({
    mutationFn: (contestId: string) =>
      api<ContestSummary[]>(`/api/contests/${contestId}/archive`, { method: 'POST' }),
    onSuccess: (d) => {
      refresh(d);
      setToArchive(null);
      toast.push('success', 'Concurso arquivado. Você pode reativá-lo depois.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  return (
    <>
      <PageHeader
        icon="atlas"
        title="Atlas dos Concursos"
        subtitle="Seus concursos e cargos-alvo."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Meus Concursos' }]}
        action={
          <PixelLinkButton to="/app/concursos/novo" variant="primary" icon="flag">
            Cadastrar concurso
          </PixelLinkButton>
        }
      />
      <ParchmentCard title="Meus Concursos" icon="temple" ribbon="blue">
        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
        ) : (
          <DataTable
            caption="Concursos cadastrados"
            rows={list.data ?? []}
            rowKey={(r) => r.positionId}
            empty={
              <EmptyState
                tone="parchment"
                icon="map"
                title="Seu atlas está em branco"
                description="Cadastre o primeiro concurso. A importação do edital (Arquivo Real) chega na versão 0.2."
                action={
                  <PixelLinkButton to="/app/concursos/novo" icon="flag">
                    Cadastrar concurso
                  </PixelLinkButton>
                }
              />
            }
            columns={[
              {
                key: 'agency',
                header: 'Órgão / Cargo',
                render: (r) => (
                  <div>
                    <p className="font-bold">{r.agency}</p>
                    <p>{r.positionName}</p>
                    {r.level ? <p className="text-xs text-ink-soft">{POSITION_LEVELS[r.level]}</p> : null}
                  </div>
                ),
              },
              { key: 'board', header: 'Banca', render: (r) => r.boardName ?? '—' },
              { key: 'date', header: 'Prova', render: (r) => fmt(r.examDate) },
              {
                key: 'status',
                header: 'Situação',
                render: (r) =>
                  r.isPrimary ? (
                    <StatusBadge tone="success">Principal</StatusBadge>
                  ) : r.status === 'archived' ? (
                    <StatusBadge tone="future">Arquivado</StatusBadge>
                  ) : (
                    <StatusBadge tone="info">Ativo</StatusBadge>
                  ),
              },
              {
                key: 'actions',
                header: 'Ações',
                render: (r) => (
                  <div className="flex flex-wrap gap-2">
                    {!r.isPrimary ? (
                      <PixelButton
                        size="sm"
                        variant="secondary"
                        onClick={() => primary.mutate(r.positionId)}
                        loading={primary.isPending && primary.variables === r.positionId}
                      >
                        {r.status === 'archived' ? 'Reativar como principal' : 'Tornar principal'}
                      </PixelButton>
                    ) : null}
                    {r.status !== 'archived' ? (
                      <PixelButton size="sm" variant="ghost" onClick={() => setToArchive(r)}>
                        Arquivar
                      </PixelButton>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        )}
      </ParchmentCard>
      <PixelPanel
        variant="stone"
        className="mt-4"
        title="Próximas etapas do Atlas"
        icon="scroll"
        headingLevel={2}
      >
        <p className="text-muted">
          Detalhes do concurso, fontes oficiais e importação de edital com conferência humana serão liberados
          na versão 0.2 (Arquivo Real).
        </p>
      </PixelPanel>
      <ConfirmDialog
        open={toArchive !== null}
        onCancel={() => setToArchive(null)}
        onConfirm={() => toArchive && archive.mutate(toArchive.contestId)}
        loading={archive.isPending}
        title="Arquivar concurso?"
        confirmLabel="Arquivar"
        description={
          <p>
            <strong>{toArchive?.agency}</strong> — {toArchive?.positionName} será arquivado. Nenhum dado é
            apagado e você poderá reativá-lo.
          </p>
        }
      />
    </>
  );
}
