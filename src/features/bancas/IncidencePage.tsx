import { useState } from 'react';
import { Link } from 'react-router';
import type { IncidenceDto } from '@shared/api';
import { errorMessage } from '@/lib/api';
import { oracleLink, useSyllabus } from '@/lib/syllabus';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Select } from '@/components/ui/Form';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { pct, subjectIcon } from '@/features/academia/kit';
import { useIncidence } from './provas';

/** Faixas de incidência da legenda (participação no total). */
const BANDS = [
  { min: 0.1, label: 'Muito alta', range: '(≥ 10,0%)', cls: 'bg-ruby' },
  { min: 0.07, label: 'Alta', range: '(7,0% a 9,9%)', cls: 'bg-[#e8894f]' },
  { min: 0.04, label: 'Moderada', range: '(4,0% a 6,9%)', cls: 'bg-gold' },
  { min: 0.01, label: 'Baixa', range: '(1,0% a 3,9%)', cls: 'bg-emerald' },
  { min: 0, label: 'Muito baixa', range: '(< 1,0%)', cls: 'bg-blue' },
];
const band = (share: number) => BANDS.find((b) => share >= b.min)!;
const RANK = [
  'bg-gold',
  'bg-gold',
  'bg-gold',
  'bg-surface-3',
  'bg-surface-3',
  'bg-surface-3',
  'bg-surface-3',
];
const BAR_BY_RANK = ['bg-ruby', 'bg-[#e8894f]', 'bg-gold', 'bg-emerald', 'bg-emerald', 'bg-blue', 'bg-blue'];

function Evolution({ data }: { data: IncidenceDto['evolution'] }) {
  if (data.length < 2)
    return (
      <p className="py-8 text-center text-sm text-ink-soft">
        A evolução aparece com provas de pelo menos dois anos.
      </p>
    );
  const max = Math.max(...data.map((d) => d.share));
  const min = Math.min(...data.map((d) => d.share));
  const lo = Math.max(0, Math.floor((min - 0.05) * 20) / 20);
  const hi = Math.min(1, Math.ceil((max + 0.05) * 20) / 20);
  const y = (v: number) => 44 - ((v - lo) / (hi - lo || 1)) * 36;
  const x = (i: number) => 12 + (i * 82) / (data.length - 1);
  return (
    <svg
      viewBox="0 0 100 56"
      className="h-[170px] w-full"
      role="img"
      aria-label="Evolução da participação da disciplina por ano"
    >
      {[0, 0.5, 1].map((f) => {
        const v = lo + (hi - lo) * f;
        return (
          <g key={f}>
            <line x1="10" x2="98" y1={y(v)} y2={y(v)} stroke="#d6c08e" strokeWidth="0.3" />
            <text x="0" y={y(v) + 1} fontSize="3.2" fill="#4a3f5c">
              {Math.round(v * 100)}%
            </text>
          </g>
        );
      })}
      <polyline
        points={data.map((d, i) => `${x(i)},${y(d.share)}`).join(' ')}
        fill="none"
        stroke="#e8894f"
        strokeWidth="1.2"
      />
      {data.map((d, i) => (
        <g key={d.year}>
          <rect
            x={x(i) - 1.6}
            y={y(d.share) - 1.6}
            width="3.2"
            height="3.2"
            fill="#e9b95e"
            stroke="#1b1530"
            strokeWidth="0.4"
          />
          <text
            x={x(i)}
            y={y(d.share) - 3}
            fontSize="3.4"
            textAnchor="middle"
            fill="#292238"
            fontWeight="bold"
          >
            {(d.share * 100).toFixed(1).replace('.', ',')}%
          </text>
          <text x={x(i)} y="53" fontSize="3.4" textAnchor="middle" fill="#292238" fontWeight="bold">
            {d.year}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Pie({ d }: { d: IncidenceDto['difficulty'] }) {
  const total = d.facil + d.media + d.dificil;
  const parts = [
    { k: 'Difícil', v: d.dificil, c: '#d96c68' },
    { k: 'Médio', v: d.media, c: '#e9b95e' },
    { k: 'Fácil', v: d.facil, c: '#65b987' },
  ];
  let acc = 0;
  const arcs = parts.map((p) => {
    const a0 = (acc / total) * 2 * Math.PI;
    acc += p.v;
    const a1 = (acc / total) * 2 * Math.PI;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const P = (a: number) => `${25 + 22 * Math.sin(a)},${25 - 22 * Math.cos(a)}`;
    return {
      ...p,
      d: p.v === total ? null : `M25,25 L${P(a0)} A22,22 0 ${large} 1 ${P(a1)} Z`,
      mid: (a0 + a1) / 2,
    };
  });
  return (
    <div className="flex items-center gap-3">
      <svg
        viewBox="0 0 50 50"
        className="h-[130px] w-[130px] shrink-0"
        role="img"
        aria-label="Distribuição por dificuldade"
      >
        <circle cx="25" cy="25" r="24" fill="#1b1530" />
        {arcs.map((a) =>
          a.v === 0 ? null : a.d ? (
            <path key={a.k} d={a.d} fill={a.c} stroke="#1b1530" strokeWidth="0.6" />
          ) : (
            <circle key={a.k} cx="25" cy="25" r="22" fill={a.c} />
          ),
        )}
        {arcs.map((a) =>
          a.v / total >= 0.08 ? (
            <text
              key={`t${a.k}`}
              x={25 + 13 * Math.sin(a.mid)}
              y={26.5 - 13 * Math.cos(a.mid)}
              fontSize="5"
              textAnchor="middle"
              fill="#fff"
              fontWeight="bold"
              stroke="#1b1530"
              strokeWidth="0.3"
            >
              {Math.round((a.v / total) * 100)}%
            </text>
          ) : null,
        )}
      </svg>
      <ul className="space-y-1.5 text-sm font-semibold">
        {parts.map((p) => (
          <li key={p.k} className="flex items-center gap-2">
            <span className="h-4 w-4 border-2 border-outline" style={{ background: p.c }} />
            {p.k}: {Math.round((p.v / total) * 100)}% <span className="text-ink-soft">({p.v})</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** T32 — Mapa de Incidência: calculado das provas anteriores analisadas (ou, sem elas, da distribuição oficial do edital). */
export function IncidencePage() {
  useDocumentTitle('Mapa de Incidência');
  const [subjectId, setSubjectId] = useState('');
  const [years, setYears] = useState(0);
  const q = useIncidence(subjectId, years);
  const syl = useSyllabus();
  const d = q.data;
  const fromExams = d?.source === 'provas';
  const total = d ? d.bySubject.reduce((a, b) => a + b.count, 0) : 0;
  const report = d
    ? `Faça um relatório estratégico para ${d.contest?.positionName ?? 'meu concurso'} (${d.contest?.boardName ?? 'banca'}) com base nesta incidência ${fromExams ? `de ${d.summary.exams} provas anteriores (${d.summary.questions} questões)` : 'do edital'}: ${d.bySubject
        .slice(0, 8)
        .map((b) => `${b.name} ${(b.share * 100).toFixed(1)}%`)
        .join('; ')}. ${
        d.selected
          ? `Em ${d.selected.name}: ${d.byTopic
              .slice(0, 6)
              .map((t) => `${t.topic} ${(t.share * 100).toFixed(1)}%${t.trend === 'up' ? ' (alta)' : ''}`)
              .join('; ')}.`
          : ''
      } Lembre que incidência histórica não garante cobrança futura.`
    : '';

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="chart" size={38} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
          Mapa de Incidência de Assuntos
        </h1>
        <nav
          aria-label="Trilha"
          className="frame frame-sm ml-auto flex flex-wrap items-center gap-1 bg-surface font-display text-parchment"
        >
          <PixelIcon name="temple" size={22} />
          <Link to="/app/concursos" className="hover:text-gold">
            Atlas dos Concursos
          </Link>{' '}
          ›{' '}
          <Link to="/app/bancas" className="hover:text-gold">
            Inteligência da Banca
          </Link>{' '}
          › <span className="text-gold">Mapa de Incidência</span>
        </nav>
      </header>

      <section className="frame frame-parchment mb-3 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]">
        <div className="min-w-0 sm:col-span-2 xl:col-span-1">
          <p className="font-display text-sm font-bold whitespace-nowrap">Concurso Selecionado</p>
          <p className="truncate border-2 border-parchment-3 bg-paper-soft px-2 py-2 font-semibold">
            {d?.contest ? `${d.contest.agency} – ${d.contest.positionName}` : '—'}
          </p>
        </div>
        <div className="min-w-0">
          <p className="font-display text-sm font-bold">Banca</p>
          <p className="truncate border-2 border-parchment-3 bg-paper-soft px-2 py-2 font-semibold">
            {d?.contest?.boardName ?? '—'}
          </p>
        </div>
        <label className="block min-w-0">
          <span className="font-display text-sm font-bold whitespace-nowrap">Período das Provas</span>
          <Select value={years} onChange={(e) => setYears(Number(e.target.value))} disabled={!fromExams}>
            <option value={0}>Todas as provas</option>
            <option value={3}>Últimos 3 anos</option>
            <option value={5}>Últimos 5 anos</option>
            <option value={10}>Últimos 10 anos</option>
          </Select>
        </label>
        <label className="block min-w-0">
          <span className="font-display text-sm font-bold whitespace-nowrap">Disciplina em foco</span>
          <Select
            value={subjectId || d?.selected?.subjectId || ''}
            onChange={(e) => setSubjectId(e.target.value)}
            disabled={!fromExams}
          >
            {(syl.data?.subjects ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
        <PixelButton icon="cycle" loading={q.isFetching} onClick={() => void q.refetch()}>
          Atualizar Análise
        </PixelButton>
      </section>

      {q.isLoading ? (
        <Skeleton className="h-[520px]" />
      ) : q.isError || !d ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <>
          {!fromExams ? (
            <div className="frame frame-violet mb-3 flex flex-wrap items-center gap-3 text-parchment">
              <PixelIcon name="info" size={28} />
              <p className="flex-1 text-sm">
                {d.source === 'edital'
                  ? 'Ainda não há provas anteriores analisadas: abaixo está a distribuição OFICIAL de questões do seu edital. Importe provas da banca para ver a incidência histórica por assunto, a evolução e a dificuldade.'
                  : 'Sem dados: aprove o edital e importe provas anteriores da banca.'}
              </p>
              <PixelLinkButton to="/app/bancas/provas" variant="gold" icon="scroll">
                Importar provas anteriores
              </PixelLinkButton>
            </div>
          ) : null}
          <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_300px]">
            <section className="frame frame-parchment">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2
                  className="flex items-center gap-2 bg-ruby-dark px-3 py-1 font-display text-lg font-bold text-gold-light"
                  style={{ clipPath: 'polygon(0 0,100% 0,96% 50%,100% 100%,0 100%,4% 50%)' }}
                >
                  <PixelIcon name="openbook" size={22} /> Incidência por Disciplina
                </h2>
                <span className="border-2 border-outline bg-violet-dark px-2 py-0.5 font-display text-sm font-bold text-gold-light">
                  Total: {total} questões
                </span>
              </div>
              <table className="w-full text-sm">
                <thead className="text-left font-display text-xs text-ink-soft">
                  <tr>
                    <th className="w-8 py-1">#</th>
                    <th>Disciplina</th>
                    <th className="w-[38%]">Incidência</th>
                    <th className="text-right">Questões</th>
                  </tr>
                </thead>
                <tbody>
                  {d.bySubject.map((b, i) => (
                    <tr
                      key={b.subjectId ?? 'outra'}
                      className={cn(
                        'border-t-2 border-parchment-3',
                        d.selected?.subjectId === b.subjectId && 'bg-gold/20',
                      )}
                    >
                      <td className="py-1.5">
                        <span
                          className={cn(
                            'flex h-6 w-6 items-center justify-center rounded-full border-2 border-outline font-display text-xs font-bold',
                            RANK[i] ?? 'bg-surface-3 text-parchment',
                            i > 2 && 'text-parchment',
                          )}
                        >
                          {i + 1}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          disabled={!fromExams || !b.subjectId}
                          onClick={() => b.subjectId && setSubjectId(b.subjectId)}
                          className="flex items-center gap-1.5 text-left font-semibold enabled:hover:underline"
                        >
                          <PixelIcon name={subjectIcon(b.name)} size={18} /> {b.name}
                        </button>
                      </td>
                      <td>
                        <span className="flex items-center gap-1.5">
                          <span className="w-12 font-display font-bold">{pct(b.share, 1)}</span>
                          <span className="pixel-bar h-3.5 flex-1" aria-hidden="true">
                            <span
                              className={BAR_BY_RANK[i] ?? 'bg-blue'}
                              style={{ width: `${(b.share / (d.bySubject[0]?.share || 1)) * 100}%` }}
                            />
                          </span>
                        </span>
                      </td>
                      <td className="text-right font-display font-bold">{b.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-xs text-ink-soft">
                {fromExams
                  ? `Fonte: ${d.summary.exams} prova(s) analisada(s); questões anuladas excluídas.`
                  : 'Fonte: quadro de provas do edital aprovado.'}
              </p>
            </section>

            <section className="frame frame-parchment">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2
                  className="flex items-center gap-2 bg-ruby-dark px-3 py-1 font-display text-base font-bold text-gold-light"
                  style={{ clipPath: 'polygon(0 0,100% 0,96% 50%,100% 100%,0 100%,4% 50%)' }}
                >
                  <PixelIcon name="openbook" size={20} /> Incidência por Assunto{' '}
                  {d.selected ? `(${d.selected.name})` : ''}
                </h2>
              </div>
              {fromExams && d.byTopic.length ? (
                <table className="w-full text-sm">
                  <thead className="text-left font-display text-xs text-ink-soft">
                    <tr>
                      <th className="w-8 py-1">#</th>
                      <th>Assunto</th>
                      <th className="w-[34%]">Incidência</th>
                      <th className="text-center">Tendência</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.byTopic.map((t, i) => {
                      const bd = band(t.share);
                      return (
                        <tr key={t.topic} className="border-t-2 border-parchment-3">
                          <td className="py-1">
                            <span
                              className={cn(
                                'flex h-6 w-6 items-center justify-center border-2 border-outline font-display text-xs font-bold text-ink',
                                bd.cls,
                              )}
                            >
                              {i + 1}
                            </span>
                          </td>
                          <td className="font-semibold">{t.topic}</td>
                          <td>
                            <span className="flex items-center gap-1.5">
                              <span className="w-12 font-display font-bold">{pct(t.share, 1)}</span>
                              <span className="pixel-bar h-3.5 flex-1" aria-hidden="true">
                                <span
                                  className={bd.cls}
                                  style={{ width: `${(t.share / (d.byTopic[0]?.share || 1)) * 100}%` }}
                                />
                              </span>
                            </span>
                          </td>
                          <td
                            className="text-center font-display text-lg font-bold"
                            aria-label={
                              t.trend === 'up'
                                ? 'em alta'
                                : t.trend === 'down'
                                  ? 'em queda'
                                  : t.trend === 'flat'
                                    ? 'estável'
                                    : 'sem dados'
                            }
                          >
                            {t.trend === 'up' ? (
                              <span className="text-emerald-dark">↑</span>
                            ) : t.trend === 'down' ? (
                              <span className="text-ruby-dark">↓</span>
                            ) : t.trend === 'flat' ? (
                              '≈'
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="py-6 text-center text-sm text-ink-soft">
                  A incidência por assunto vem da classificação das provas anteriores (o edital não informa
                  questões por assunto).
                </p>
              )}
              <p className="mt-1 text-xs text-ink-soft">
                Percentual dentro da disciplina. Tendência: participação nos anos mais recentes × mais
                antigos.
              </p>
            </section>

            <aside className="flex flex-col gap-3">
              <section className="frame frame-parchment">
                <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
                  <PixelIcon name="chart" size={22} /> Resumo da Análise
                </h2>
                <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
                  <dt className="flex items-center gap-1">
                    <PixelIcon name="target" size={16} /> Provas analisadas:
                  </dt>
                  <dd className="font-display font-bold">{d.summary.exams}</dd>
                  <dt className="flex items-center gap-1">
                    <PixelIcon name="openbook" size={16} /> Questões mapeadas:
                  </dt>
                  <dd className="font-display font-bold">{d.summary.questions}</dd>
                  <dt className="flex items-center gap-1">
                    <PixelIcon name="books" size={16} /> Disciplinas:
                  </dt>
                  <dd className="font-display font-bold">{d.summary.subjects}</dd>
                  <dt className="flex items-center gap-1">
                    <PixelIcon name="crystal" size={16} /> Assuntos identificados:
                  </dt>
                  <dd className="font-display font-bold">{d.summary.topics}</dd>
                </dl>
              </section>
              <section className="frame frame-parchment">
                <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
                  <PixelIcon name="flame" size={22} /> Legenda de Incidência
                </h2>
                <ul className="space-y-1 text-sm">
                  {BANDS.map((b) => (
                    <li key={b.label} className="flex items-center gap-2">
                      <span className={cn('h-4 w-8 border-2 border-outline', b.cls)} />{' '}
                      <b className="flex-1">{b.label}</b> <span className="text-xs">{b.range}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="frame frame-parchment">
                <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
                  <PixelIcon name="bulb" size={22} /> Principais Insights
                </h2>
                {d.insights.length ? (
                  <ul className="space-y-1 text-sm">
                    {d.insights.map((x) => (
                      <li key={x} className="flex gap-2">
                        <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" /> {x}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-soft">Os insights são calculados das provas analisadas.</p>
                )}
              </section>
            </aside>
          </div>

          <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <section className="flex items-end gap-2">
              <OracleSprite scale={4} className="shrink-0" />
              <div className="frame frame-parchment flex-1">
                <p className="mx-auto mb-1 w-fit bg-violet-dark px-3 font-display font-bold text-gold-light">
                  Dica do Oráculo
                </p>
                <p className="text-sm">
                  Priorize os assuntos com maior incidência e tendência de alta, sem deixar de cobrir todo o
                  conteúdo do edital!
                </p>
              </div>
            </section>
            <section className="frame frame-parchment">
              <h2 className="mb-1 flex items-center gap-2 font-display font-bold">
                <PixelIcon name="temple" size={20} /> Evolução da Incidência{' '}
                {d.selected ? `(${d.selected.name})` : ''}
              </h2>
              {fromExams ? (
                <Evolution data={d.evolution} />
              ) : (
                <p className="py-8 text-center text-sm text-ink-soft">
                  Disponível com provas anteriores analisadas.
                </p>
              )}
            </section>
            <section className="frame frame-parchment">
              <h2 className="mb-1 flex items-center gap-2 font-display font-bold">
                <PixelIcon name="target" size={20} /> Distribuição por Nível de Dificuldade
              </h2>
              {fromExams && d.difficulty.facil + d.difficulty.media + d.difficulty.dificil > 0 ? (
                <Pie d={d.difficulty} />
              ) : (
                <p className="py-8 text-center text-sm text-ink-soft">
                  Disponível com provas anteriores analisadas.
                </p>
              )}
              <p className="text-xs text-ink-soft">
                Dificuldade estimada pelo Analista (IA) para cada questão.
              </p>
            </section>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-[auto_1fr_1fr_1.3fr]">
            <PixelLinkButton to="/app/bancas" variant="secondary" size="lg" icon="arrowleft">
              Voltar
            </PixelLinkButton>
            <PixelLinkButton to="/app/bancas/provas" variant="secondary" size="lg" icon="openbook">
              Ver Provas Anteriores
            </PixelLinkButton>
            <PixelLinkButton to={oracleLink(report)} variant="ai" size="lg" icon="scroll">
              Gerar Relatório Estratégico
            </PixelLinkButton>
            <PixelLinkButton
              to={`/app/planejador${fromExams ? '?incidencia=1' : ''}`}
              size="lg"
              icon="calendar"
            >
              Aplicar ao Plano de Estudos
            </PixelLinkButton>
          </div>
        </>
      )}
    </>
  );
}
