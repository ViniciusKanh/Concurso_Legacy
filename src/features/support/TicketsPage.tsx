/** Minhas Solicitações: todos os chamados do usuário, com abas de status e busca. */
import { useMemo, useState } from 'react';
import type { TicketSummaryDto } from '@shared/api';
import { errorMessage } from '@/lib/api';
import { useMyTickets } from '@/lib/support';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Form';
import { BoardTitle, Panel, PillTabs } from '@/components/ui/Board';
import { NewTicketModal, TicketsTable } from './kit';

type Tab = 'todos' | 'abertos' | 'resolvidos' | 'cancelados';
const OPEN = ['aberto', 'em_atendimento', 'aguardando_usuario'];

export function TicketsPage() {
  useDocumentTitle('Minhas Solicitações');
  const q = useMyTickets();
  const [tab, setTab] = useState<Tab>('todos');
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const all = useMemo(() => q.data ?? [], [q.data]);
  const list = useMemo(() => {
    const f: Record<Tab, (t: TicketSummaryDto) => boolean> = {
      todos: () => true,
      abertos: (t) => OPEN.includes(t.status),
      resolvidos: (t) => t.status === 'resolvido',
      cancelados: (t) => t.status === 'cancelado',
    };
    const s = term.trim().toLowerCase();
    return all.filter(
      (t) => f[tab](t) && (!s || t.subject.toLowerCase().includes(s) || t.code.toLowerCase().includes(s)),
    );
  }, [all, tab, term]);
  return (
    <>
      <BoardTitle
        icon="ticket"
        title="Minhas Solicitações"
        subtitle="Acompanhe seus chamados com a equipe do Reino."
        right={
          <>
            <PixelLinkButton to="/app/suporte" variant="ghost" icon="arrowleft" size="sm">
              Central
            </PixelLinkButton>
            <PixelButton icon="plus" size="sm" onClick={() => setOpen(true)}>
              Nova Solicitação
            </PixelButton>
          </>
        }
      />
      <Panel
        tone="parchment"
        icon="ticket"
        title="Chamados"
        extra={
          <PillTabs<Tab>
            label="Filtrar"
            size="sm"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'todos', label: 'Todos', count: all.length },
              { id: 'abertos', label: 'Em aberto', count: all.filter((t) => OPEN.includes(t.status)).length },
              {
                id: 'resolvidos',
                label: 'Resolvidos',
                count: all.filter((t) => t.status === 'resolvido').length,
              },
              {
                id: 'cancelados',
                label: 'Cancelados',
                count: all.filter((t) => t.status === 'cancelado').length,
              },
            ]}
          />
        }
      >
        <label className="mb-2 flex max-w-md items-center gap-2">
          <span className="sr-only">Buscar chamado</span>
          <Input
            placeholder="Buscar por assunto ou número (#CL-…)"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        {q.isLoading ? (
          <Skeleton className="h-48" />
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : (
          <TicketsTable
            tickets={list}
            hrefFor={(t) => `/app/suporte/chamados/${t.id}`}
            empty={all.length ? 'Nenhum chamado encontrado.' : 'Você ainda não abriu chamados.'}
          />
        )}
      </Panel>
      <NewTicketModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
