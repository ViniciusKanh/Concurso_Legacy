/**
 * Central de Operações (equipe): gestão de chamados, SLAs, atendentes e operação do suporte.
 * Abas: Visão Geral (composição do protótipo), Solicitações, Fila, Equipe, Relatórios e Base de Conhecimento.
 */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type {
  KbArticleDto,
  SupportCategoryDto,
  SupportStaffDto,
  TicketDetailDto,
  TicketSummaryDto,
} from '@shared/api';
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  SLA_HOURS,
  STATUS_LABEL,
  SUPPORT_CATEGORIES,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
} from '@shared/domain/support';
import { api, errorMessage } from '@/lib/api';
import { skeys, useStaffOverview, useSupportAction } from '@/lib/support';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { PixelButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Checkbox, FormField, Input, Select } from '@/components/ui/Form';
import { ConfirmDialog, Modal } from '@/components/ui/Overlay';
import {
  AreaChart,
  BoardTitle,
  CHART,
  DateChip,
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
  elapsedMin,
  fmtMin,
  fmtPct,
  relTime,
  weekdayShort,
} from '@/components/ui/Board';
import { CATEGORY_COLOR, NewTicketModal, PriorityBadge, SupportScene, TicketsTable } from './kit';

type Tab = 'visao' | 'solicitacoes' | 'fila' | 'equipe' | 'relatorios' | 'base';
type Range = 7 | 30 | 90;

const STATUS_COLOR: Record<string, string> = {
  resolvido: CHART.emerald,
  em_atendimento: CHART.blue,
  aguardando_usuario: CHART.gold,
  aberto: CHART.slate,
  atrasado: CHART.ruby,
  cancelado: CHART.violet,
};
const statusName = (s: string) =>
  s === 'atrasado'
    ? 'Atrasado (SLA)'
    : s === 'aberto'
      ? 'Novo'
      : STATUS_LABEL[s as keyof typeof STATUS_LABEL];

export function OperationsPage() {
  useDocumentTitle('Central de Operações');
  const [tab, setTab] = useState<Tab>('visao');
  const [range, setRange] = useState<Range>(7);
  const [newTicket, setNewTicket] = useState(false);
  const [slaInfo, setSlaInfo] = useState(false);
  const q = useStaffOverview(range);
  return (
    <>
      <BoardTitle
        icon="headset"
        title="Central de Atendimento"
        subtitle="Gestão de chamados, SLAs, atendentes e operação do suporte."
        right={<DateChip time />}
      />
      <nav className="mb-3 flex flex-wrap items-center gap-2">
        <PillTabs<Tab>
          label="Seções da operação"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'visao', label: 'Visão Geral', icon: 'castle' },
            { id: 'solicitacoes', label: 'Solicitações', icon: 'ticket' },
            { id: 'fila', label: 'Fila de Atendimento', icon: 'menu' },
            { id: 'equipe', label: 'Equipe', icon: 'users' },
            { id: 'relatorios', label: 'Relatórios', icon: 'chart' },
            { id: 'base', label: 'Base de Conhecimento', icon: 'openbook' },
          ]}
        />
        {tab === 'visao' || tab === 'relatorios' || tab === 'equipe' ? (
          <span className="ml-auto">
            <PillTabs<`${Range}`>
              label="Período"
              size="sm"
              value={`${range}`}
              onChange={(v) => setRange(Number(v) as Range)}
              items={[
                { id: '7', label: 'Últimos 7 dias' },
                { id: '30', label: '30 dias' },
                { id: '90', label: '90 dias' },
              ]}
            />
          </span>
        ) : null}
      </nav>

      {tab === 'solicitacoes' ? (
        <Requests />
      ) : tab === 'base' ? (
        <KbAdmin />
      ) : q.isLoading ? (
        <Skeleton className="h-[640px]" />
      ) : q.isError || !q.data ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : tab === 'visao' ? (
        <Overview d={q.data} go={setTab} onNew={() => setNewTicket(true)} onSla={() => setSlaInfo(true)} />
      ) : tab === 'fila' ? (
        <Queue d={q.data} />
      ) : tab === 'equipe' ? (
        <Team d={q.data} />
      ) : (
        <Reports d={q.data} />
      )}
      <NewTicketModal open={newTicket} onClose={() => setNewTicket(false)} />
      <Modal open={slaInfo} onClose={() => setSlaInfo(false)} title="Metas de SLA">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left font-display">
              <th>Prioridade</th>
              <th>1ª resposta</th>
              <th>Resolução</th>
            </tr>
          </thead>
          <tbody>
            {SUPPORT_PRIORITIES.map((p) => (
              <tr key={p}>
                <td className="py-1">
                  <PriorityBadge p={p} />
                </td>
                <td>até {SLA_HOURS[p].firstResponse} h</td>
                <td>até {SLA_HOURS[p].resolution} h</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted">
          As metas são regras do sistema (decisão D020) e valem para todos os chamados. Para mudá-las é
          preciso uma nova versão da plataforma.
        </p>
      </Modal>
    </>
  );
}

function rangeLabel(r: number) {
  return r === 7 ? '7d' : r === 30 ? '30d' : '90d';
}

function Overview({
  d,
  go,
  onNew,
  onSla,
}: {
  d: SupportStaffDto;
  go: (t: Tab) => void;
  onNew: () => void;
  onSla: () => void;
}) {
  const k = d.kpis;
  const total = d.byStatus.reduce((s, x) => s + x.count, 0);
  const quick: Array<{ icon: IconName; label: string; on: () => void; primary?: boolean }> = [
    { icon: 'plus', label: 'Novo Chamado', on: onNew, primary: true },
    { icon: 'ticket', label: 'Solicitações', on: () => go('solicitacoes') },
    { icon: 'openbook', label: 'Base de Conhecimento', on: () => go('base') },
    { icon: 'chart', label: 'Relatórios', on: () => go('relatorios') },
    { icon: 'shield', label: 'Metas de SLA', on: onSla },
    { icon: 'users', label: 'Fila de Atendimento', on: () => go('fila') },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 lg:grid-cols-12">
        <div className="frame frame-gold-night p-1 lg:col-span-4">
          <SupportScene className="h-40 w-full lg:h-full lg:min-h-40" />
        </div>
        <Panel tone="parchment" icon="bolt" title="Ações Rápidas" className="lg:col-span-8">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {quick.map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={b.on}
                className={cn(
                  'flex items-center justify-center gap-2 border-[3px] border-outline px-3 py-2.5 font-display text-lg font-bold shadow-[inset_0_-4px_0_rgb(0_0_0_/_0.2)] hover:brightness-110',
                  b.primary ? 'bg-emerald text-parchment text-shadow-pixel' : 'bg-paper-soft text-ink',
                )}
              >
                <PixelIcon name={b.icon} size={26} />
                {b.label}
              </button>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi icon="ticket" label="Chamados abertos" value={k.open} sub="Novos, sem responsável" />
        <Kpi
          icon="hourglass"
          label="Em atendimento"
          value={k.inProgress}
          sub={`${k.waitingUser} aguardando o cliente`}
        />
        <Kpi
          icon="check"
          label="Resolvidos (hoje)"
          value={k.resolvedToday}
          delta={
            <Delta
              value={
                k.resolvedYesterday ? (k.resolvedToday - k.resolvedYesterday) / k.resolvedYesterday : null
              }
            />
          }
          sub={`Ontem: ${k.resolvedYesterday}`}
        />
        <Kpi icon="warning" label="Atrasados (SLA)" value={k.overdue} sub="Sem 1ª resposta na meta" />
        <Kpi
          icon="hourglass"
          label="Tempo médio de resposta"
          value={fmtMin(k.avgFirstResponseMin)}
          delta={
            <Delta
              value={
                k.avgFirstResponseMin !== null && k.avgFirstResponsePrevMin !== null
                  ? k.avgFirstResponseMin - k.avgFirstResponsePrevMin
                  : null
              }
              unit="min"
              goodWhen="down"
            />
          }
          sub={`1ª resposta (${rangeLabel(d.range)})`}
        />
        <Kpi
          icon="trophy"
          label={`Taxa de resolução (${rangeLabel(d.range)})`}
          value={fmtPct(k.resolutionRate)}
          delta={
            <Delta
              value={
                k.resolutionRate !== null && k.resolutionRatePrev !== null
                  ? k.resolutionRate - k.resolutionRatePrev
                  : null
              }
              unit="pp"
            />
          }
        />
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel tone="parchment" icon="target" title="Distribuição por Status">
          {total ? (
            <Donut
              tone="parchment"
              center={total}
              sub={`Chamados (${rangeLabel(d.range)})`}
              segments={d.byStatus.map((s) => ({
                label: statusName(s.status),
                value: s.count,
                color: STATUS_COLOR[s.status]!,
              }))}
            />
          ) : (
            <NoData>Nenhum chamado no período.</NoData>
          )}
        </Panel>
        <Panel tone="parchment" icon="hourglass" title="Indicadores de SLA">
          <div className="flex flex-col gap-3">
            {[
              {
                icon: 'chat' as const,
                l: 'Primeira resposta',
                meta: `Meta: ≤ ${SLA_HOURS.media.firstResponse} h (média)`,
                v: d.sla.firstResponse,
              },
              {
                icon: 'gear' as const,
                l: 'Tempo de resolução',
                meta: `Meta: ≤ ${SLA_HOURS.media.resolution} h (média)`,
                v: d.sla.resolution,
              },
              { icon: 'target' as const, l: 'Cumprimento geral', meta: 'Meta: ≥ 90%', v: d.sla.overall },
            ].map((x) => (
              <div key={x.l}>
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <PixelIcon name={x.icon} size={22} /> {x.l}
                  <span className="ml-auto text-xs font-normal text-ink-soft">{x.meta}</span>
                </p>
                <HBar
                  tone="parchment"
                  label=""
                  value={x.v}
                  color={
                    x.v === null
                      ? CHART.slate
                      : x.v >= 0.9
                        ? CHART.emerald
                        : x.v >= 0.75
                          ? CHART.gold
                          : CHART.ruby
                  }
                />
              </div>
            ))}
          </div>
        </Panel>
        <Panel tone="parchment" icon="users" title="Desempenho por Atendente">
          <TeamTable rows={d.team} compact />
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel tone="parchment" icon="cycle" title="Atividades Recentes">
          {d.activities.length ? (
            <ul className="flex flex-col gap-1.5 text-sm">
              {d.activities.slice(0, 6).map((a) => (
                <li key={a.id} className="flex items-start gap-2">
                  <PixelIcon
                    name={
                      a.kind === 'status'
                        ? 'check'
                        : a.kind === 'nota'
                          ? 'quill'
                          : a.kind === 'resposta'
                            ? 'headset'
                            : 'chat'
                    }
                    size={18}
                  />
                  <Link
                    to={`/admin/operacoes/chamado/${a.ticketId}`}
                    className="flex-1 leading-tight hover:underline"
                  >
                    <strong>{a.code}</strong> {a.text}
                  </Link>
                  <span className="shrink-0 text-xs text-ink-soft">{relTime(a.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <NoData>Nenhuma atividade ainda.</NoData>
          )}
        </Panel>
        <Panel
          tone="parchment"
          icon="bell"
          title={`Alertas e Pendências${d.alerts.length ? ` (${d.alerts.length})` : ''}`}
        >
          {d.alerts.length ? (
            <ul className="flex flex-col gap-2">
              {d.alerts.map((a) => (
                <li
                  key={a.title}
                  className="flex items-start gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
                >
                  <PixelIcon name={a.level === 'info' ? 'info' : 'warning'} size={26} />
                  <div className="flex-1">
                    <p className={cn('font-bold', a.level === 'alta' && 'text-ruby-dark')}>{a.title}</p>
                    <p className="text-xs text-ink-soft">{a.detail}</p>
                  </div>
                  <span
                    className={cn(
                      'border-2 border-outline px-1 text-xs font-bold',
                      a.level === 'alta'
                        ? 'bg-ruby text-parchment'
                        : a.level === 'media'
                          ? 'bg-gold'
                          : 'bg-blue',
                    )}
                  >
                    {a.level === 'alta' ? 'Alta' : a.level === 'media' ? 'Média' : 'Info'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <NoData>Tudo em ordem: nenhuma pendência. ✓</NoData>
          )}
        </Panel>
        <Panel tone="parchment" icon="chart" title="Resumo Operacional">
          <ul className="divide-y divide-parchment-3 text-sm">
            {[
              ['ticket', `Total de chamados (${rangeLabel(d.range)})`, String(d.summary.total)],
              ['check', 'Taxa de resolução', fmtPct(d.summary.resolutionRate)],
              ['hourglass', 'Tempo médio de resolução', fmtMin(d.summary.avgResolutionMin)],
              ['users', 'Atendentes ativos', String(d.summary.activeAgents)],
            ].map(([i, l, v]) => (
              <li key={l} className="flex items-center gap-2 py-1.5">
                <PixelIcon name={i as IconName} size={22} />
                <span className="flex-1">{l}</span>
                <span className="font-display text-lg font-bold">{v}</span>
              </li>
            ))}
            <li className="flex items-center gap-2 py-1.5">
              <PixelIcon name="chart" size={22} />
              <span className="flex-1">Volume vs. período anterior</span>
              {d.summary.volumeChange === null ? (
                <span>—</span>
              ) : (
                <Delta value={d.summary.volumeChange} goodWhen="down" />
              )}
            </li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function TeamTable({ rows, compact }: { rows: SupportStaffDto['team']; compact?: boolean }) {
  if (!rows.length) return <NoData>Nenhum administrador cadastrado.</NoData>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b-2 border-parchment-3 text-left font-display">
            <th className="py-1 pr-2">Atendente</th>
            {!compact ? <th className="px-2">Status</th> : null}
            <th className="px-1 text-center">Atendidos</th>
            <th className="px-1 text-center">Resolvidos</th>
            <th className="px-1 text-center">SLA</th>
            <th className="pl-1 text-right">TM resp.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id} className="border-b border-parchment-3/70">
              <td className="py-1.5 font-semibold">
                <span className="flex items-center gap-1.5">
                  <PixelIcon name="headset" size={18} />
                  {m.name}
                </span>
              </td>
              {!compact ? (
                <td>
                  <StatusDot status={m.status} />
                </td>
              ) : null}
              <td className="text-center">{m.assigned}</td>
              <td className="text-center">{m.resolved}</td>
              <td className="text-center">
                <span
                  className={cn(
                    'inline-block min-w-12 border-2 border-outline px-1 font-bold',
                    m.slaRate === null
                      ? 'bg-parchment-2'
                      : m.slaRate >= 0.9
                        ? 'bg-emerald text-parchment'
                        : 'bg-gold',
                  )}
                >
                  {m.slaRate === null ? '—' : `${Math.round(m.slaRate * 100)}%`}
                </span>
              </td>
              <td className="text-right">{fmtMin(m.avgFirstResponseMin)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Queue({ d }: { d: SupportStaffDto }) {
  const nav = useNavigate();
  const next = useSupportAction(
    () => api<TicketDetailDto | null>('/api/admin/support/next', { body: {} }),
    (t) => (t ? `${t.code} atribuído a você.` : 'Fila vazia: nenhum chamado novo sem responsável.'),
    (t) => {
      if (t) nav(`/admin/operacoes/chamado/${t.id}`);
    },
  );
  return (
    <Panel
      icon="menu"
      title="Fila de Solicitações"
      extra={
        <span className="border-2 border-outline bg-ruby px-2 font-display text-sm font-bold">
          {d.kpis.open + d.kpis.inProgress} na fila
        </span>
      }
    >
      {d.queue.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="border-b-2 border-gold-dark/60 text-left font-display">
                <th className="py-1"># Ticket</th>
                <th>Assunto</th>
                <th>Prioridade</th>
                <th>Status</th>
                <th className="text-right">Tempo na fila</th>
              </tr>
            </thead>
            <tbody>
              {d.queue.map((t) => (
                <tr key={t.id} className="border-b border-surface-3">
                  <td className="py-1.5 font-display font-bold">
                    <Link to={`/admin/operacoes/chamado/${t.id}`} className="hover:underline">
                      {t.code}
                    </Link>
                  </td>
                  <td className="max-w-[320px] truncate">{t.subject}</td>
                  <td>
                    <PriorityBadge p={t.priority} />
                  </td>
                  <td>{t.status === 'aberto' ? 'Novo' : 'Em atendimento'}</td>
                  <td className="text-right whitespace-nowrap">⏱ {fmtMin(elapsedMin(t.createdAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <NoData>Fila vazia. ✓</NoData>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <PixelButton icon="play" loading={next.isPending} onClick={() => next.mutate(undefined)}>
          Atender Próximo da Fila
        </PixelButton>
      </div>
    </Panel>
  );
}

function Team({ d }: { d: SupportStaffDto }) {
  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Panel tone="parchment" icon="users" title={`Desempenho por Atendente (${rangeLabel(d.range)})`}>
        <TeamTable rows={d.team} />
      </Panel>
      <Panel icon="users" title={`Status da Equipe (${d.team.length})`}>
        <ul className="flex flex-col gap-2">
          {d.team.map((m) => (
            <li key={m.id} className="flex items-center gap-2">
              <PixelIcon name="headset" size={24} />
              <span className="flex-1 font-semibold">{m.name}</span>
              <StatusDot status={m.status} />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          A equipe é formada pelos administradores. “Online” = ativo nos últimos 15 minutos.
        </p>
      </Panel>
    </div>
  );
}

function Reports({ d }: { d: SupportStaffDto }) {
  const total = d.byStatus.reduce((s, x) => s + x.count, 0);
  const catTotal = d.byCategory.reduce((s, x) => s + x.count, 0);
  const labels = d.evolution.map((e) => `${d.range === 90 ? 'Sem.' : weekdayShort(e.date)}\n${dm(e.date)}`);
  return (
    <div className="grid gap-3 xl:grid-cols-3">
      <Panel tone="parchment" icon="chart" title="Evolução de Atendimentos" className="xl:col-span-2">
        <Legend
          items={[
            { label: 'Abertos', color: CHART.blue },
            { label: 'Resolvidos', color: CHART.emerald },
          ]}
        />
        <AreaChart
          labels={labels}
          series={[
            { name: 'Abertos', color: CHART.blue, values: d.evolution.map((e) => e.opened) },
            { name: 'Resolvidos', color: CHART.emerald, values: d.evolution.map((e) => e.resolved) },
          ]}
        />
      </Panel>
      <Panel tone="parchment" icon="target" title="Atendimentos por Status">
        {total ? (
          <Donut
            tone="parchment"
            center={total}
            sub="Total"
            segments={d.byStatus.map((s) => ({
              label: statusName(s.status),
              value: s.count,
              color: STATUS_COLOR[s.status]!,
            }))}
          />
        ) : (
          <NoData />
        )}
      </Panel>
      <Panel tone="parchment" icon="books" title="Por Categoria">
        {catTotal ? (
          <div className="flex flex-col gap-2">
            {d.byCategory.map((c) => (
              <HBar
                tone="parchment"
                key={c.category}
                label={CATEGORY_LABEL[c.category]}
                value={c.count / catTotal}
                color={CATEGORY_COLOR[c.category]}
                right={String(c.count)}
              />
            ))}
          </div>
        ) : (
          <NoData />
        )}
      </Panel>
      <Panel tone="parchment" icon="flag" title="Por Prioridade">
        <div className="flex flex-col gap-2">
          {d.byPriority.map((p) => (
            <HBar
              tone="parchment"
              key={p.priority}
              label={PRIORITY_LABEL[p.priority]}
              value={d.summary.total ? p.count / d.summary.total : 0}
              color={p.priority === 'alta' ? CHART.ruby : p.priority === 'media' ? CHART.gold : CHART.blue}
              right={String(p.count)}
            />
          ))}
        </div>
      </Panel>
      <Panel tone="parchment" icon="star" title="Satisfação (CSAT)">
        <p className="font-display text-4xl font-bold">
          {d.kpis.csat.avg === null ? '—' : `${String(d.kpis.csat.avg).replace('.', ',')} / 5`}
        </p>
        <Stars value={d.kpis.csat.avg} size={24} />
        <p className="mt-1 text-sm text-ink-soft">{d.kpis.csat.count} avaliação(ões) no período.</p>
      </Panel>
    </div>
  );
}

function Requests() {
  const [status, setStatus] = useState('abertos');
  const [priority, setPriority] = useState('');
  const [term, setTerm] = useState('');
  const f = `status=${status}&priority=${priority}&q=${encodeURIComponent(term.trim())}`;
  const q = useQuery({
    queryKey: skeys.staffList(f),
    queryFn: () => api<TicketSummaryDto[]>(`/api/admin/support/tickets?${f}`),
  });
  return (
    <Panel tone="parchment" icon="ticket" title="Solicitações">
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-sm font-semibold">
          Status
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="abertos">Em aberto (todos)</option>
            <option value="">Todos</option>
            {SUPPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col text-sm font-semibold">
          Prioridade
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">Todas</option>
            {SUPPORT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-w-60 flex-1 flex-col text-sm font-semibold">
          Consultar ticket
          <Input
            placeholder="Número (#CL-01001) ou assunto"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
      </div>
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <TicketsTable
          tickets={q.data ?? []}
          hrefFor={(t) => `/admin/operacoes/chamado/${t.id}`}
          staff
          empty="Nenhum chamado com esses filtros."
        />
      )}
    </Panel>
  );
}

const EMPTY_ART = { title: '', category: 'outro' as SupportCategoryDto, body: '', published: true };

function KbAdmin() {
  const q = useQuery({ queryKey: skeys.adminKb, queryFn: () => api<KbArticleDto[]>('/api/admin/kb') });
  const [edit, setEdit] = useState<(typeof EMPTY_ART & { id?: string }) | null>(null);
  const [del, setDel] = useState<KbArticleDto | null>(null);
  const save = useSupportAction(
    (a: typeof EMPTY_ART & { id?: string }) =>
      api<KbArticleDto>(a.id ? `/api/admin/kb/${a.id}` : '/api/admin/kb', {
        method: a.id ? 'PUT' : 'POST',
        body: { title: a.title, category: a.category, body: a.body, published: a.published },
      }),
    'Artigo salvo.',
    () => setEdit(null),
  );
  const remove = useSupportAction(
    (id: string) => api(`/api/admin/kb/${id}`, { method: 'DELETE' }),
    'Artigo excluído.',
    () => setDel(null),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (edit) save.mutate(edit);
  };
  return (
    <Panel
      tone="parchment"
      icon="openbook"
      title="Base de Conhecimento"
      extra={
        <PixelButton size="sm" icon="plus" onClick={() => setEdit({ ...EMPTY_ART })}>
          Novo artigo
        </PixelButton>
      }
    >
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : q.isError ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b-2 border-parchment-3 text-left font-display">
                <th className="py-1">Artigo</th>
                <th>Categoria</th>
                <th className="text-center">Publicado</th>
                <th className="text-center">Leituras</th>
                <th className="text-center">Útil 👍/👎</th>
                <th className="text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {(q.data ?? []).map((a) => (
                <tr key={a.id} className="border-b border-parchment-3/70">
                  <td className="py-1.5 font-semibold">{a.title}</td>
                  <td>{CATEGORY_LABEL[a.category]}</td>
                  <td className="text-center">{a.published ? 'Sim' : 'Rascunho'}</td>
                  <td className="text-center">{a.views}</td>
                  <td className="text-center">
                    {a.helpfulYes}/{a.helpfulNo}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <PixelButton
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setEdit({
                          id: a.id,
                          title: a.title,
                          category: a.category,
                          body: a.body,
                          published: a.published,
                        })
                      }
                    >
                      Editar
                    </PixelButton>{' '}
                    <PixelButton size="sm" variant="danger" onClick={() => setDel(a)}>
                      Excluir
                    </PixelButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal
        open={edit !== null}
        onClose={() => setEdit(null)}
        title={edit?.id ? 'Editar artigo' : 'Novo artigo'}
      >
        {edit ? (
          <form onSubmit={submit} className="frame frame-parchment flex flex-col gap-3">
            <FormField label="Título" required>
              {(f) => (
                <Input
                  id={f.id}
                  value={edit.title}
                  minLength={5}
                  maxLength={140}
                  required
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                />
              )}
            </FormField>
            <FormField label="Categoria">
              {(f) => (
                <Select
                  id={f.id}
                  value={edit.category}
                  onChange={(e) => setEdit({ ...edit, category: e.target.value as SupportCategoryDto })}
                >
                  {SUPPORT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABEL[c]}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              label="Conteúdo"
              required
              hint="Parágrafos separados por linha em branco; listas com “- ” ou “1. ”."
            >
              {(f) => (
                <textarea
                  id={f.id}
                  aria-describedby={f.describedBy}
                  className="pixel-input min-h-48"
                  value={edit.body}
                  minLength={20}
                  maxLength={20000}
                  required
                  onChange={(e) => setEdit({ ...edit, body: e.target.value })}
                />
              )}
            </FormField>
            <Checkbox
              label="Publicado (visível para os estudantes)"
              checked={edit.published}
              onChange={(e) => setEdit({ ...edit, published: e.target.checked })}
            />
            <div className="flex justify-end gap-2">
              <PixelButton type="button" variant="ghost" onClick={() => setEdit(null)}>
                Cancelar
              </PixelButton>
              <PixelButton type="submit" icon="check" loading={save.isPending}>
                Salvar
              </PixelButton>
            </div>
          </form>
        ) : null}
      </Modal>
      <ConfirmDialog
        open={del !== null}
        onCancel={() => setDel(null)}
        onConfirm={() => del && remove.mutate(del.id)}
        loading={remove.isPending}
        title="Excluir artigo?"
        description={`“${del?.title ?? ''}” será removido da Base de Conhecimento. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir"
      />
    </Panel>
  );
}
