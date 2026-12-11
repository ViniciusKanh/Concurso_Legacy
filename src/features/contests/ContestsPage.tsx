/**
 * T15 — Atlas dos Concursos (protótipo): abas Radar, Meus Concursos, Comparador e Calendário; busca e
 * filtros; Meu Concurso Ativo, Resumo do Concurso (datas e vagas extraídas do edital aprovado), Comparativo
 * de Conteúdo (peso no edital × seu acerto), Outras oportunidades (seus outros concursos) e Incidência.
 * Nada é inventado: concursos externos só entram quando você os cadastra.
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary } from '@shared/api';
import { POSITION_LEVELS } from '@shared/schemas/contest';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { useBoard } from '@/lib/academia';
import { useContestCalendar } from '@/lib/calendar';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui/Feedback';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { Input, Select } from '@/components/ui/Form';
import { BoardTitle, CHART, HBar, Legend, NoData, Panel, PillTabs, RadarChart } from '@/components/ui/Board';
import { useScene } from '@/lib/themeAssets';

type Tab = 'radar' | 'meus' | 'comparador' | 'calendario';

function fmt(d: string | null | undefined) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
const level = (c: ContestSummary) => (c.level ? POSITION_LEVELS[c.level] : '—');

export function ContestsPage() {
  const hallBg = useScene('atlas');
  useDocumentTitle('Atlas dos Concursos');
  const qc = useQueryClient();
  const toast = useToast();
  const cal = useContestCalendar();
  const board = useBoard();
  const [sp] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const a = sp.get('aba');
    return a === 'meus' || a === 'comparador' || a === 'calendario' ? a : 'radar';
  });
  const [term, setTerm] = useState(() => sp.get('q') ?? '');
  const [lvl, setLvl] = useState('');
  const [sit, setSit] = useState('ativos');
  const [toArchive, setToArchive] = useState<ContestSummary | null>(null);

  const refresh = (data: ContestSummary[]) => {
    qc.setQueryData(keys.contests, data);
    void qc.invalidateQueries({ queryKey: keys.dashboard });
    void qc.invalidateQueries({ queryKey: ['syllabus'] });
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

  const s = term.trim().toLowerCase();
  const filtered = cal.contests.filter(
    (c) =>
      (!s || `${c.agency} ${c.positionName} ${c.boardName ?? ''}`.toLowerCase().includes(s)) &&
      (!lvl || c.level === lvl) &&
      (sit === 'todos' || (sit === 'ativos' ? c.status === 'active' : c.status === 'archived')),
  );
  const p = cal.primary;
  const others = filtered.filter((c) => !c.isPrimary);
  const b = board.data;
  const inc = (b?.incidence ?? []).filter((x) => x.share !== null).slice(0, 6);
  const perf = new Map((b?.performance ?? []).map((x) => [x.subjectId, x.accuracy]));
  const maxShare = Math.max(0.0001, ...inc.map((x) => x.share ?? 0));

  return (
    <>
      <BoardTitle
        icon="temple"
        title="Atlas dos Concursos"
        subtitle="Explore seus concursos, compare cargos e acompanhe o calendário."
        right={
          <PillTabs<Tab>
            label="Seções do Atlas"
            size="sm"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'radar', label: 'Radar', icon: 'target' },
              { id: 'meus', label: 'Meus Concursos', count: cal.contests.length },
              { id: 'comparador', label: 'Comparador' },
              { id: 'calendario', label: 'Calendário', icon: 'calendar' },
            ]}
          />
        }
      />

      <div className="frame frame-gold-night mb-3 flex flex-wrap items-end gap-2 py-2 text-parchment">
        <label className="flex min-w-60 flex-1 flex-col text-sm">
          <span className="sr-only">Buscar</span>
          <Input
            placeholder="Buscar por órgão, cargo ou banca…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-1 text-sm font-semibold">
          Nível
          <Select value={lvl} onChange={(e) => setLvl(e.target.value)} className="w-auto">
            <option value="">Todos</option>
            {Object.entries(POSITION_LEVELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex items-center gap-1 text-sm font-semibold">
          Situação
          <Select value={sit} onChange={(e) => setSit(e.target.value)} className="w-auto">
            <option value="ativos">Ativos</option>
            <option value="arquivados">Arquivados</option>
            <option value="todos">Todos</option>
          </Select>
        </label>
        <PixelLinkButton to="/app/concursos/novo" icon="plus">
          Cadastrar Concurso
        </PixelLinkButton>
      </div>

      {cal.loading ? (
        <Skeleton className="h-[520px]" />
      ) : !cal.contests.length ? (
        <section className="frame frame-parchment">
          <EmptyState
            tone="parchment"
            icon="map"
            title="Seu atlas está em branco"
            description="Cadastre o primeiro concurso e depois importe o edital no Arquivo Real."
            action={
              <PixelLinkButton to="/app/concursos/novo" icon="flag">
                Cadastrar concurso
              </PixelLinkButton>
            }
          />
        </section>
      ) : tab === 'radar' ? (
        <div className="grid gap-3 xl:grid-cols-12">
          <section
            aria-labelledby="ativo-titulo"
            className="frame frame-gold-night relative min-h-56 overflow-hidden p-0 text-parchment xl:col-span-5"
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: `url(${hallBg.url})`, imageRendering: hallBg.rendering }}
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-night via-night/85 to-transparent p-3 pt-10">
              <span className="border-2 border-outline bg-emerald-dark px-1.5 text-xs font-bold">
                ✓ Meu Concurso Ativo
              </span>
              {p ? (
                <>
                  <h2
                    id="ativo-titulo"
                    className="mt-1 font-display text-2xl leading-tight font-bold text-gold text-shadow-pixel"
                  >
                    {p.agency}
                  </h2>
                  <p className="font-semibold">{p.positionName}</p>
                  <p className="mt-1 flex flex-wrap gap-3 text-sm">
                    <span className="flex items-center gap-1">
                      <PixelIcon name="temple" size={16} /> Banca: {p.boardName ?? '—'}
                    </span>
                    <span className="flex items-center gap-1">
                      <PixelIcon name="chart" size={16} /> Nível: {level(p)}
                    </span>
                  </p>
                  <PixelLinkButton
                    to="/app/editais"
                    size="sm"
                    variant="secondary"
                    icon="arrowright"
                    className="mt-2"
                  >
                    Ver detalhes
                  </PixelLinkButton>
                  <PixelLinkButton
                    to={`/app/salao?c=${p.positionId}`}
                    size="sm"
                    variant="ai"
                    icon="users"
                    className="mt-2 ml-2"
                  >
                    Salão dos Mestres
                  </PixelLinkButton>
                </>
              ) : (
                <h2 id="ativo-titulo" className="mt-1 font-display text-xl">
                  Escolha um concurso principal em “Meus Concursos”.
                </h2>
              )}
            </div>
          </section>

          <Panel icon="scroll" title="Resumo do Concurso" tone="parchment" className="xl:col-span-3">
            <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-2 text-sm">
              <dt className="flex items-center gap-1.5 font-semibold">
                <PixelIcon name="calendar" size={18} /> Inscrições:
              </dt>
              <dd>
                {cal.extraction?.registrationStart.value || cal.extraction?.registrationEnd.value
                  ? `${fmt(cal.extraction?.registrationStart.value)} a ${fmt(cal.extraction?.registrationEnd.value)}`
                  : '—'}
              </dd>
              <dt className="flex items-center gap-1.5 font-semibold">
                <PixelIcon name="flag" size={18} /> Prova:
              </dt>
              <dd>{fmt(cal.events.find((e) => e.key === 'prova')?.date)}</dd>
              <dt className="flex items-center gap-1.5 font-semibold">
                <PixelIcon name="users" size={18} /> Vagas:
              </dt>
              <dd>{cal.position?.vacancies ?? '—'}</dd>
              <dt className="flex items-center gap-1.5 font-semibold">
                <PixelIcon name="scroll" size={18} /> Remuneração:
              </dt>
              <dd>{cal.position?.salary ?? '—'}</dd>
              <dt className="flex items-center gap-1.5 font-semibold">
                <PixelIcon name="info" size={18} /> Situação:
              </dt>
              <dd>
                {!cal.extraction
                  ? 'Aguardando edital'
                  : cal.isCurrent
                    ? 'Edital vigente · em preparação'
                    : 'Edital anterior · preparação antecipada'}
              </dd>
            </dl>
            <p className="mt-2 text-xs text-ink-soft">
              Dados extraídos do edital aprovado (com página de origem na conferência).
            </p>
          </Panel>

          <Panel icon="target" title="Comparativo de Conteúdo" className="xl:col-span-4">
            {inc.length >= 3 ? (
              <div className="flex flex-col items-center">
                <RadarChart
                  axes={inc.map((x) => x.name)}
                  series={[
                    {
                      name: 'Peso no edital',
                      color: CHART.violet,
                      values: inc.map((x) => (x.share ?? 0) / maxShare),
                    },
                    {
                      name: 'Seu acerto',
                      color: CHART.blue,
                      values: inc.map((x) => perf.get(x.subjectId) ?? null),
                    },
                  ]}
                />
                <Legend
                  items={[
                    { label: 'Peso no edital (relativo)', color: CHART.violet },
                    { label: 'Seu acerto', color: CHART.blue },
                  ]}
                />
              </div>
            ) : (
              <NoData>Aprove um edital com 3+ disciplinas para comparar peso e desempenho.</NoData>
            )}
          </Panel>

          <Panel icon="star" title="Outras Oportunidades" tone="parchment" className="xl:col-span-6">
            {others.length ? (
              <ul className="flex flex-col gap-2">
                {others.map((c) => (
                  <li
                    key={c.positionId}
                    className="flex flex-wrap items-center gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
                  >
                    <PixelIcon
                      name="star"
                      size={24}
                      className={c.status === 'archived' ? 'opacity-40 grayscale' : ''}
                    />
                    <span className="flex h-9 w-9 items-center justify-center border-2 border-outline bg-blue-dark">
                      <PixelIcon name="temple" size={22} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold">{c.agency}</p>
                      <p className="truncate text-xs text-ink-soft">
                        {c.positionName} · {c.boardName ?? 'banca a definir'}
                      </p>
                    </div>
                    <span className="border-2 border-outline bg-parchment-2 px-1 text-xs font-bold">
                      {c.examDate ? `Prova ${fmt(c.examDate)}` : 'Previsto'}
                    </span>
                    <PixelButton
                      size="sm"
                      variant="secondary"
                      loading={primary.isPending && primary.variables === c.positionId}
                      onClick={() => primary.mutate(c.positionId)}
                    >
                      Tornar principal
                    </PixelButton>
                  </li>
                ))}
              </ul>
            ) : (
              <NoData>
                Nenhum outro concurso no seu radar.{' '}
                <Link to="/app/concursos/novo" className="font-bold underline">
                  Cadastre outro
                </Link>{' '}
                para comparar.
              </NoData>
            )}
          </Panel>

          <Panel
            icon="chart"
            title={`Incidência no Edital${p?.boardName ? ` (${p.boardName})` : ''}`}
            className="xl:col-span-6"
            extra={
              <PixelLinkButton to="/app/bancas/incidencia" size="sm" variant="ai">
                Ver análise completa
              </PixelLinkButton>
            }
          >
            {board.isError ? (
              <ErrorState message={errorMessage(board.error)} onRetry={() => board.refetch()} />
            ) : inc.length ? (
              <div className="flex flex-col gap-2">
                {inc.map((x) => (
                  <HBar
                    key={x.subjectId}
                    label={x.name}
                    value={x.share}
                    color={CHART.violet}
                    labelWidth="w-44"
                  />
                ))}
                <p className="text-xs text-muted">
                  Base: questões por disciplina no edital
                  {b?.editalTotal ? ` (${b.editalTotal} questões)` : ''}. Para a incidência histórica da
                  banca, envie provas anteriores.
                </p>
              </div>
            ) : (
              <NoData>Sem distribuição de questões no edital aprovado.</NoData>
            )}
          </Panel>
        </div>
      ) : tab === 'meus' ? (
        <section className="frame frame-parchment" aria-label="Meus concursos">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b-2 border-parchment-3 text-left font-display">
                  <th className="py-1">Órgão / Cargo</th>
                  <th>Banca</th>
                  <th>Prova</th>
                  <th>Situação</th>
                  <th className="text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.positionId} className="border-b border-parchment-3/70">
                    <td className="py-1.5">
                      <p className="font-bold">{r.agency}</p>
                      <p>{r.positionName}</p>
                      <p className="text-xs text-ink-soft">{level(r)}</p>
                    </td>
                    <td>{r.boardName ?? '—'}</td>
                    <td>{fmt(r.examDate)}</td>
                    <td>
                      {r.isPrimary ? (
                        <StatusBadge tone="success">Principal</StatusBadge>
                      ) : r.status === 'archived' ? (
                        <StatusBadge tone="future">Arquivado</StatusBadge>
                      ) : (
                        <StatusBadge tone="info">Ativo</StatusBadge>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length ? (
              <p className="py-4 text-center text-sm text-ink-soft">Nenhum concurso com esses filtros.</p>
            ) : null}
          </div>
        </section>
      ) : tab === 'comparador' ? (
        <section className="frame frame-parchment overflow-x-auto" aria-label="Comparador de concursos">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b-2 border-parchment-3 text-left font-display">
                <th className="py-1">Critério</th>
                {filtered.slice(0, 4).map((c) => (
                  <th key={c.positionId} className={cn('px-2', c.isPrimary && 'bg-gold/30')}>
                    {c.agency}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Cargo', (c: ContestSummary) => c.positionName],
                  ['Nível', level],
                  ['Banca', (c: ContestSummary) => c.boardName ?? '—'],
                  ['Data da prova', (c: ContestSummary) => fmt(c.examDate)],
                  [
                    'Dias até a prova',
                    (c: ContestSummary) => {
                      if (!c.examDate) return '—';
                      const n = Math.round(
                        (Date.parse(`${c.examDate}T12:00:00Z`) -
                          Date.parse(`${new Date().toISOString().slice(0, 10)}T12:00:00Z`)) /
                          86400_000,
                      );
                      return n >= 0 ? `${n} dias` : 'Já realizada';
                    },
                  ],
                  [
                    'Situação',
                    (c: ContestSummary) =>
                      c.isPrimary ? 'Principal' : c.status === 'archived' ? 'Arquivado' : 'Ativo',
                  ],
                ] as const
              ).map(([label, fn]) => (
                <tr key={label} className="border-b border-parchment-3/70">
                  <th className="py-1.5 text-left font-semibold">{label}</th>
                  {filtered.slice(0, 4).map((c) => (
                    <td key={c.positionId} className={cn('px-2', c.isPrimary && 'bg-gold/20')}>
                      {fn(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-soft">
            Compara até 4 concursos do seu atlas (use os filtros acima).
          </p>
        </section>
      ) : (
        <Panel icon="calendar" title="Calendário" tone="parchment">
          <ol className="flex flex-col gap-2">
            {[
              ...cal.events
                .filter((e) => e.date)
                .map((e) => ({
                  k: e.key,
                  label: `${e.label} — ${p?.agency ?? ''}`,
                  date: e.date!,
                  page: e.page,
                })),
              ...cal.contests
                .filter((c) => !c.isPrimary && c.examDate)
                .map((c) => ({
                  k: c.positionId,
                  label: `Prova — ${c.agency}`,
                  date: c.examDate!,
                  page: null,
                })),
            ]
              .sort((a, b2) => a.date.localeCompare(b2.date))
              .map((e) => (
                <li
                  key={e.k}
                  className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
                >
                  <PixelIcon name="calendar" size={22} />
                  <span className="flex-1 font-semibold">{e.label}</span>
                  {e.page ? <span className="text-xs text-ink-soft">p. {e.page}</span> : null}
                  <span className="font-display font-bold">{fmt(e.date)}</span>
                </li>
              ))}
          </ol>
          {!cal.events.some((e) => e.date) && !cal.contests.some((c) => c.examDate) ? (
            <NoData>
              Nenhuma data conhecida ainda. Elas aparecem quando o edital é aprovado ou a data da prova é
              informada.
            </NoData>
          ) : null}
        </Panel>
      )}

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
