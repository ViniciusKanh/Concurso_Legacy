/**
 * Central de Atendimento (usuário) — composição do protótipo: saudação com a cena do suporte, Oráculo do
 * Suporte, 6 indicadores, volume de tickets, categorias, SLA por prioridade, tickets recentes com abas,
 * indicadores operacionais, principais assuntos, atualizações do sistema, ações rápidas, atendimentos de
 * hoje, equipe e prioridades da fila. Indicadores da plataforma são agregados (sem dados de terceiros).
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { SupportCategoryDto, TicketSummaryDto } from '@shared/api';
import { CATEGORY_LABEL, PRIORITY_LABEL } from '@shared/domain/support';
import { errorMessage } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useChangelog, useSupportOverview } from '@/lib/support';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import {
  BarLineChart,
  BoardTitle,
  CHART,
  Delta,
  Donut,
  HBar,
  Kpi,
  Legend,
  NoData,
  Panel,
  PillTabs,
  Stars,
  StatusDot,
  dm,
  fmtMin,
  fmtPct,
  weekdayShort,
} from '@/components/ui/Board';
import { CATEGORY_COLOR, CATEGORY_ICON, NewTicketModal, QueueTag, SupportScene, TicketsTable } from './kit';

type Tab = 'todos' | 'abertos' | 'em_atendimento' | 'aguardando' | 'resolvidos';
const PRI = { alta: 0, media: 1, baixa: 2 } as const;
const ratio = (a: number, b: number) => (b ? (a - b) / b : null);

export function SupportPage() {
  useDocumentTitle('Central de Atendimento');
  const q = useSupportOverview();
  const session = useSession();
  const changelog = useChangelog();
  const [modal, setModal] = useState<SupportCategoryDto | null>(null);
  const [tab, setTab] = useState<Tab>('todos');
  const d = q.data;
  const tickets = useMemo(() => d?.mine.tickets ?? [], [d]);
  const filtered = useMemo(() => {
    const f: Record<Tab, (t: TicketSummaryDto) => boolean> = {
      todos: () => true,
      abertos: (t) => t.status === 'aberto',
      em_atendimento: (t) => t.status === 'em_atendimento',
      aguardando: (t) => t.status === 'aguardando_usuario',
      resolvidos: (t) => t.status === 'resolvido',
    };
    return tickets.filter(f[tab]);
  }, [tickets, tab]);

  if (q.isLoading) return <Skeleton className="h-[640px]" />;
  if (q.isError || !d) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const p = d.platform;
  const name = session.data?.user?.displayName?.split(' ')[0] ?? 'aventureiro';
  const count = (fn: (t: TicketSummaryDto) => boolean) => tickets.filter(fn).length;
  const queue = tickets
    .filter((t) => ['aberto', 'em_atendimento', 'aguardando_usuario'].includes(t.status))
    .sort((a, b) => PRI[a.priority] - PRI[b.priority] || a.createdAt.localeCompare(b.createdAt))
    .slice(0, 5);
  const catTotal = p.byCategory.reduce((s, c) => s + c.count, 0);

  return (
    <>
      <BoardTitle
        icon="headset"
        title="Central de Atendimento"
        subtitle="Suporte, dúvidas e solicitações do seu Reino."
      />

      <div className="mb-3 grid gap-3 xl:grid-cols-12">
        <section
          aria-label="Boas-vindas"
          className="frame frame-gold-night flex flex-col gap-3 text-parchment sm:flex-row xl:col-span-9"
        >
          <SupportScene className="h-36 shrink-0 sm:h-auto sm:min-h-36 sm:w-[46%]" />
          <div className="flex flex-col justify-center gap-2">
            <p className="font-display text-3xl font-bold text-gold text-shadow-pixel">Olá, {name}!</p>
            <p>
              Precisa de ajuda? Abra uma solicitação, acompanhe o andamento ou consulte a base de
              conhecimento.
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <PixelButton icon="plus" onClick={() => setModal('aulas')}>
                Nova Solicitação
              </PixelButton>
              <PixelLinkButton to="/app/suporte/chamados" variant="secondary" icon="ticket">
                Meus Tickets
              </PixelLinkButton>
              <PixelLinkButton to="/app/suporte/base" variant="ai" icon="openbook">
                Base de Conhecimento
              </PixelLinkButton>
            </div>
          </div>
        </section>
        <section
          aria-labelledby="oraculo-suporte"
          className="frame frame-parchment flex items-center gap-3 xl:col-span-3"
        >
          <OracleSprite scale={3} className="shrink-0" />
          <div>
            <h2 id="oraculo-suporte" className="font-display text-xl font-bold">
              ✦ Oráculo do Suporte
            </h2>
            <p className="text-sm text-ink-soft">
              Dúvidas frequentes, guias e soluções rápidas para você continuar sua jornada sem obstáculos.
            </p>
            <Link to="/app/suporte/base" className="mt-1 inline-block text-sm font-bold underline">
              Consultar a base →
            </Link>
          </div>
        </section>
      </div>

      <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi
          icon="ticket"
          label="Tickets abertos"
          value={d.mine.open}
          sub="Seus chamados aguardando"
          delta={<Delta value={ratio(d.mine.openedLast7d, d.mine.openedPrev7d)} goodWhen="down" />}
        />
        <Kpi icon="hourglass" label="Em atendimento" value={d.mine.inProgress} sub="Com a equipe agora" />
        <Kpi
          icon="check"
          label="Resolvidos (7 dias)"
          value={d.mine.resolved7d}
          delta={<Delta value={ratio(d.mine.resolved7d, d.mine.resolvedPrev7d)} />}
          sub="Seus chamados"
        />
        <Kpi
          icon="target"
          label="SLA no prazo"
          value={fmtPct(p.slaRate)}
          delta={
            <Delta
              value={p.slaRate !== null && p.slaRatePrev !== null ? p.slaRate - p.slaRatePrev : null}
              unit="pp"
            />
          }
          sub="1ª resposta, 30 dias (plataforma)"
        />
        <Kpi
          icon="hourglass"
          label="Tempo médio (1ª resposta)"
          value={fmtMin(p.avgFirstResponseMin)}
          delta={
            <Delta
              value={
                p.avgFirstResponseMin !== null && p.avgFirstResponsePrevMin !== null
                  ? p.avgFirstResponseMin - p.avgFirstResponsePrevMin
                  : null
              }
              unit="min"
              goodWhen="down"
            />
          }
          sub="Últimos 7 dias (plataforma)"
        />
        <Kpi
          icon="star"
          label="Satisfação (CSAT)"
          value={p.csat.avg === null ? '—' : `${String(p.csat.avg).replace('.', ',')} / 5`}
          sub={p.csat.count ? <Stars value={p.csat.avg} size={14} /> : 'Sem avaliações ainda'}
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-12">
        <div className="grid gap-3 xl:col-span-9">
          <div className="grid gap-3 lg:grid-cols-3">
            <Panel
              icon="chart"
              title="Volume de Tickets"
              extra={<span className="text-xs text-muted">Últimos 7 dias</span>}
            >
              <Legend
                items={[
                  { label: 'Abertos', color: CHART.violet },
                  { label: 'Resolvidos', color: CHART.emerald },
                  { label: 'SLA (%)', color: CHART.gold, line: true },
                ]}
              />
              <BarLineChart
                labels={p.volume.map((v) => `${weekdayShort(v.date)}\n${dm(v.date)}`)}
                bars={[
                  { name: 'Abertos', color: CHART.violet, values: p.volume.map((v) => v.opened) },
                  { name: 'Resolvidos', color: CHART.emerald, values: p.volume.map((v) => v.resolved) },
                ]}
                line={{ name: 'SLA', color: CHART.gold, values: p.volume.map((v) => v.sla) }}
              />
            </Panel>
            <Panel
              icon="books"
              title="Tickets por Categoria"
              extra={<span className="text-xs text-muted">30 dias</span>}
            >
              {catTotal ? (
                <Donut
                  size={140}
                  center={catTotal}
                  sub="Tickets"
                  segments={p.byCategory.map((c) => ({
                    label: CATEGORY_LABEL[c.category],
                    value: c.count,
                    color: CATEGORY_COLOR[c.category],
                  }))}
                />
              ) : (
                <NoData>Nenhum chamado nos últimos 30 dias.</NoData>
              )}
            </Panel>
            <Panel
              icon="shield"
              title="SLA por Prioridade"
              extra={<span className="text-xs text-muted">30 dias</span>}
            >
              <div className="flex flex-col gap-4 pt-2">
                {p.slaByPriority.map((s) => (
                  <HBar
                    key={s.priority}
                    labelWidth="w-16"
                    icon={s.priority === 'alta' ? 'warning' : s.priority === 'media' ? 'bell' : 'info'}
                    label={PRIORITY_LABEL[s.priority]}
                    value={s.rate}
                    color={
                      s.rate === null
                        ? CHART.slate
                        : s.rate >= 0.9
                          ? CHART.emerald
                          : s.rate >= 0.75
                            ? CHART.gold
                            : CHART.orange
                    }
                  />
                ))}
                <p className="text-xs text-muted">Chamados respondidos dentro da meta de 1ª resposta.</p>
              </div>
            </Panel>
          </div>

          <Panel
            tone="parchment"
            icon="ticket"
            title="Meus Tickets Recentes"
            extra={
              <PillTabs<Tab>
                label="Filtrar tickets"
                size="sm"
                value={tab}
                onChange={setTab}
                items={[
                  { id: 'todos', label: 'Todos', count: tickets.length },
                  { id: 'abertos', label: 'Abertos', count: count((t) => t.status === 'aberto') },
                  {
                    id: 'em_atendimento',
                    label: 'Em atendimento',
                    count: count((t) => t.status === 'em_atendimento'),
                  },
                  {
                    id: 'aguardando',
                    label: 'Aguardando',
                    count: count((t) => t.status === 'aguardando_usuario'),
                  },
                  { id: 'resolvidos', label: 'Resolvidos', count: count((t) => t.status === 'resolvido') },
                ]}
              />
            }
          >
            <TicketsTable
              tickets={filtered.slice(0, 8)}
              hrefFor={(t) => `/app/suporte/chamados/${t.id}`}
              empty={
                tickets.length
                  ? 'Nenhum chamado neste filtro.'
                  : 'Você ainda não abriu chamados. Precisa de ajuda? Clique em “Nova Solicitação”.'
              }
            />
            {tickets.length > 8 ? (
              <Link to="/app/suporte/chamados" className="mt-2 inline-block text-sm font-bold underline">
                Ver todos os {tickets.length} chamados →
              </Link>
            ) : null}
          </Panel>

          <div className="grid gap-3 md:grid-cols-2">
            <Panel
              icon="chart"
              title="Indicadores Operacionais"
              extra={<span className="text-xs text-muted">30 dias</span>}
            >
              <div className="grid grid-cols-2 gap-2">
                {[
                  { icon: 'chat' as const, v: String(p.total30d), l: 'Total de tickets' },
                  { icon: 'check' as const, v: String(p.resolved30d), l: 'Resolvidos' },
                  {
                    icon: 'hourglass' as const,
                    v: fmtMin(p.avgResolutionMin),
                    l: 'Tempo médio de resolução',
                  },
                  {
                    icon: 'star' as const,
                    v: p.csat.avg === null ? '—' : `${String(p.csat.avg).replace('.', ',')}/5`,
                    l: `Satisfação (${p.csat.count} respostas)`,
                  },
                ].map((x) => (
                  <div
                    key={x.l}
                    className="flex flex-col items-center border-2 border-gold-dark bg-night-deep p-2 text-center"
                  >
                    <PixelIcon name={x.icon} size={30} />
                    <span className="font-display text-xl font-bold">{x.v}</span>
                    <span className="text-xs leading-tight text-muted">{x.l}</span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel
              icon="menu"
              title="Principais Assuntos"
              extra={<span className="text-xs text-muted">Top 5</span>}
            >
              {catTotal ? (
                <div className="flex flex-col gap-2">
                  {p.byCategory.slice(0, 5).map((c) => (
                    <HBar
                      key={c.category}
                      labelWidth="w-36"
                      label={CATEGORY_LABEL[c.category]}
                      value={c.count / catTotal}
                      color={CATEGORY_COLOR[c.category]}
                    />
                  ))}
                </div>
              ) : (
                <NoData />
              )}
            </Panel>
            <Panel icon="bell" title="Últimas Atualizações">
              <ul className="flex flex-col gap-2 text-sm">
                {(changelog.data ?? []).slice(0, 4).map((c) => (
                  <li key={c.text} className="flex items-start gap-2">
                    <span
                      className={cn(
                        'shrink-0 border-2 border-outline px-1 text-xs font-bold',
                        c.kind === 'novo'
                          ? 'bg-emerald-dark'
                          : c.kind === 'correcao'
                            ? 'bg-ruby-dark'
                            : 'bg-blue-dark',
                      )}
                    >
                      {c.kind === 'novo' ? 'Novo' : c.kind === 'correcao' ? 'Correção' : 'Atualização'}
                    </span>
                    <span className="flex-1 leading-tight">{c.text}</span>
                    <span className="shrink-0 text-xs text-muted">v{c.version}</span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel icon="bolt" title="Ações Rápidas">
              <div className="flex flex-col gap-2">
                <PixelButton icon="plus" full onClick={() => setModal('aulas')}>
                  Abrir Solicitação
                </PixelButton>
                <PixelLinkButton to="/app/suporte/base" variant="secondary" icon="openbook" full>
                  Consultar FAQ
                </PixelLinkButton>
                <PixelLinkButton to="/status" variant="ai" icon="chart" full>
                  Status do Sistema
                </PixelLinkButton>
                <PixelButton variant="ai" icon="warning" full onClick={() => setModal('bug')}>
                  Relatar Problema
                </PixelButton>
              </div>
            </Panel>
          </div>
        </div>

        <aside className="grid content-start gap-3 xl:col-span-3">
          <Panel tone="parchment" icon="calendar" title="Atendimentos Hoje">
            <ul className="divide-y divide-parchment-3 text-sm">
              {[
                ['ticket', 'Novos tickets', p.today.new],
                ['chat', 'Respondidos', p.today.responded],
                ['check', 'Resolvidos', p.today.resolved],
                ['search', 'Em análise', p.today.inAnalysis],
              ].map(([i, l, v]) => (
                <li key={l as string} className="flex items-center gap-2 py-1.5">
                  <PixelIcon name={i as 'ticket'} size={20} />
                  <span className="flex-1">{l}</span>
                  <span className="font-display text-lg font-bold">{v}</span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-ink-soft">Totais da plataforma hoje (horário de Brasília).</p>
          </Panel>
          <Panel tone="parchment" icon="users" title="Equipe de Suporte">
            {d.team.length ? (
              <ul className="flex flex-col gap-2">
                {d.team.map((m) => (
                  <li key={m.id} className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center border-2 border-outline bg-blue-dark">
                      <PixelIcon name="headset" size={24} />
                    </span>
                    <span className="flex-1 font-semibold">{m.name}</span>
                    <StatusDot status={m.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <NoData>Equipe ainda não configurada.</NoData>
            )}
          </Panel>
          <Panel tone="parchment" icon="flag" title="Prioridades da Fila">
            {queue.length ? (
              <ul className="flex flex-col gap-1.5 text-sm">
                {queue.map((t) => (
                  <li key={t.id}>
                    <Link
                      to={`/app/suporte/chamados/${t.id}`}
                      className="flex items-center gap-2 hover:underline"
                    >
                      <PixelIcon name={CATEGORY_ICON[t.category]} size={20} />
                      <span className="flex-1 truncate font-semibold">{t.subject}</span>
                      <QueueTag p={t.priority} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <NoData>Nenhum chamado seu na fila. ✓</NoData>
            )}
          </Panel>
        </aside>
      </div>

      <NewTicketModal
        key={modal ?? 'fechado'}
        open={modal !== null}
        onClose={() => setModal(null)}
        initialCategory={modal ?? 'aulas'}
      />
    </>
  );
}
