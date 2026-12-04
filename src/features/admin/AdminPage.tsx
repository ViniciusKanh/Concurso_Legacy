import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { AdminOverviewDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader, Tabs } from '@/components/ui/Navigation';
import { ConfigPanel } from './ConfigPanel';
import { ApiLab } from './ApiLab';
import { PlatformPanel } from './PlatformPanel';
import { MonitoringPanel, ReportsPanel } from './ReportsPanel';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

const COUNTERS: Array<{ key: keyof AdminOverviewDto['counts']; label: string; icon: IconName }> = [
  { key: 'users', label: 'Contas', icon: 'user' },
  { key: 'onboardingCompleted', label: 'Diagnósticos concluídos', icon: 'wizard' },
  { key: 'activeSessions', label: 'Sessões ativas', icon: 'door' },
  { key: 'contests', label: 'Concursos ativos', icon: 'temple' },
  { key: 'admins', label: 'Administradores', icon: 'shield' },
];

/** T80 — Painel Administrativo (versão mínima, somente leitura, protegido por RBAC no servidor). */
function Overview() {
  const q = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api<AdminOverviewDto>('/api/admin/overview'),
  });
  return (
    <>
      <div className="mb-3 flex justify-end">
        <PixelButton
          size="sm"
          variant="ghost"
          icon="cycle"
          onClick={() => q.refetch()}
          loading={q.isFetching}
        >
          Atualizar
        </PixelButton>
      </div>
      {q.isLoading ? (
        <LoadingState />
      ) : q.isError || !q.data ? (
        <PixelPanel>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </PixelPanel>
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {COUNTERS.map((c) => (
              <li key={c.key} className="frame frame-gold flex flex-col items-center gap-1 text-center">
                <PixelIcon name={c.icon} size={32} />
                <span className="font-display text-3xl font-bold text-gold">{q.data.counts[c.key]}</span>
                <span className="text-sm">{c.label}</span>
              </li>
            ))}
          </ul>
          <ParchmentCard
            title="Atividade recente"
            icon="scroll"
            ribbon="violet"
            action={<StatusBadge tone="success">Banco: {q.data.database}</StatusBadge>}
          >
            <DataTable
              caption="Últimos eventos de auditoria"
              rows={q.data.recentActivity}
              rowKey={(r) => `${r.createdAt}-${r.action}`}
              empty={<EmptyState tone="parchment" title="Sem eventos registrados" />}
              columns={[
                {
                  key: 'when',
                  header: 'Quando',
                  render: (r) => new Date(r.createdAt).toLocaleString('pt-BR'),
                },
                { key: 'action', header: 'Ação', render: (r) => <code>{r.action}</code> },
                { key: 'res', header: 'Recurso', render: (r) => r.resourceType },
              ]}
            />
            <p className="mt-2 text-xs text-ink-soft">
              Gerado em {new Date(q.data.generatedAt).toLocaleString('pt-BR')}. Gestão de jobs, fontes e
              conteúdo chega com os módulos correspondentes.
            </p>
          </ParchmentCard>
        </div>
      )}
    </>
  );
}

/** T80 — Painel Administrativo: visão geral e central de configuração do servidor (RBAC no servidor). */
export function AdminPage() {
  useDocumentTitle('Painel Administrativo');
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get('aba') ?? 'geral');
  return (
    <>
      <PageHeader
        icon="shield"
        title="Painel Administrativo"
        subtitle="Saúde do reino, atividade recente e configuração do servidor."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Administração' }]}
      />
      <Tabs
        label="Seções da administração"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'geral', label: 'Visão geral', icon: 'chart', content: <Overview /> },
          { id: 'plataforma', label: 'Plataforma e uso da IA', icon: 'crystal', content: <PlatformPanel /> },
          { id: 'relatos', label: 'Relatos de erro', icon: 'flag', content: <ReportsPanel /> },
          { id: 'monitoramento', label: 'Monitoramento', icon: 'warning', content: <MonitoringPanel /> },
          { id: 'config', label: 'Configuração do servidor', icon: 'gear', content: <ConfigPanel /> },
          { id: 'lab', label: 'Laboratório de APIs', icon: 'wizard', content: <ApiLab /> },
        ]}
      />
    </>
  );
}
