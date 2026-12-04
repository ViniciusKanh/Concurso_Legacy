import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { ObservatoryDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useDashboard } from '@/lib/session';
import { oracleLink } from '@/lib/syllabus';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { AchievementBadge } from '@/components/ui/Game';
import { Select } from '@/components/ui/Form';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';

function Kpi({
  icon,
  label,
  value,
  note,
  tone,
}: {
  icon: IconName;
  label: string;
  value: string;
  note: string;
  tone: string;
}) {
  return (
    <li
      className={cn(
        'frame frame-sm flex min-h-[104px] flex-col justify-between gap-1 border-image-none text-parchment',
        tone,
      )}
    >
      <p className="flex items-center gap-2 font-display text-sm font-bold">
        <PixelIcon name={icon} size={26} /> {label}
      </p>
      <p className="font-display text-3xl leading-none font-bold text-shadow-pixel">{value}</p>
      <p className="text-[0.7rem] opacity-90">{note}</p>
    </li>
  );
}

/** Gráfico de barras pixelado (SVG) — sem dependência externa. */
function Bars({ data }: { data: ObservatoryDto['oracleByDay'] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const w = 100 / data.length;
  return (
    <svg
      viewBox="0 0 100 50"
      className="h-[180px] w-full"
      preserveAspectRatio="none"
      role="img"
      aria-label="Consultas ao Oráculo por dia"
    >
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1="0" x2="100" y1={46 - f * 42} y2={46 - f * 42} stroke="#d6c08e" strokeWidth="0.3" />
      ))}
      {data.map((d, i) => {
        const h = (d.count / max) * 42;
        return (
          <g key={d.date}>
            <title>
              {d.date.split('-').reverse().join('/')}: {d.count} consulta(s)
            </title>
            <rect
              x={i * w + w * 0.18}
              y={46 - h}
              width={w * 0.64}
              height={Math.max(h, d.count ? 1 : 0.4)}
              fill={d.count ? '#75a9df' : '#d6c08e'}
              stroke="#1b1530"
              strokeWidth="0.2"
            />
          </g>
        );
      })}
      <line x1="0" x2="100" y1="46" y2="46" stroke="#1b1530" strokeWidth="0.5" />
    </svg>
  );
}

/** Linha pixelada de acerto semanal (0–100%). */
function Line({ data }: { data: ObservatoryDto['weekly'] }) {
  const pts = data.map((w, i) => ({
    x: data.length === 1 ? 50 : 6 + (i * 88) / (data.length - 1),
    y: w.accuracy === null ? null : 44 - w.accuracy * 38,
    w,
  }));
  const path = pts
    .filter((p) => p.y !== null)
    .map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`)
    .join(' ');
  return (
    <svg viewBox="0 0 100 54" className="h-[180px] w-full" role="img" aria-label="Taxa de acerto por semana">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1="5" x2="98" y1={44 - f * 38} y2={44 - f * 38} stroke="#d6c08e" strokeWidth="0.3" />
          <text x="0" y={45 - f * 38} fontSize="3" fill="#4a3f5c">
            {f * 100}%
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="#3f6fa8" strokeWidth="1.2" />
      {pts.map((p) =>
        p.y === null ? null : (
          <g key={p.w.label}>
            <rect
              x={p.x - 1.5}
              y={p.y - 1.5}
              width="3"
              height="3"
              fill="#e9b95e"
              stroke="#1b1530"
              strokeWidth="0.4"
            />
            <title>
              {p.w.label}: {Math.round((p.w.accuracy ?? 0) * 100)}% ({p.w.answered} questões)
            </title>
          </g>
        ),
      )}
      {pts.map((p) => (
        <text key={`l${p.w.label}`} x={p.x} y="52" fontSize="3" textAnchor="middle" fill="#4a3f5c">
          {p.w.label}
        </text>
      ))}
    </svg>
  );
}

/** T70 — Observatório de Desempenho: indicadores de eventos persistidos; ausência de dado ≠ desempenho zero. */
export function ObservatoryPage() {
  useDocumentTitle('Observatório de Desempenho');
  const [days, setDays] = useState(30);
  const [subject, setSubject] = useState('');
  const q = useQuery({
    queryKey: ['observatory', days],
    queryFn: () => api<ObservatoryDto>(`/api/observatory?days=${days}`),
  });
  const dash = useDashboard();
  const d = q.data;
  const coverage = d && d.topicsTotal ? Math.round((d.topicsStudied / d.topicsTotal) * 100) : 0;
  const subjects = d?.subjects ?? [];
  const shown = subject ? subjects.filter((s) => s.name === subject) : subjects;

  return (
    <>
      <header className="frame frame-gold-night mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
            <PixelIcon name="chart" size={36} />
          </span>
          <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
            Observatório de Desempenho
          </h1>
        </div>
        <p className="font-display text-parchment">
          Acompanhe sua evolução, identifique pontos fortes e fortaleça suas fraquezas.
        </p>
      </header>

      <div className="frame frame-sm frame-parchment mb-4 flex flex-wrap items-center gap-3 text-ink">
        <label className="flex items-center gap-2 font-display font-bold">
          <PixelIcon name="calendar" size={20} /> Período:
          <Select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="min-h-[38px] w-auto"
          >
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
          </Select>
        </label>
        <p className="flex items-center gap-2 font-display font-bold">
          <PixelIcon name="target" size={20} /> Concurso:
          <span className="font-body font-semibold">
            {dash.data?.primaryContest
              ? `${dash.data.primaryContest.agency} — ${dash.data.primaryContest.positionName}`
              : '—'}
          </span>
        </p>
        <label className="flex items-center gap-2 font-display font-bold">
          <PixelIcon name="books" size={20} /> Disciplina:
          <Select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="min-h-[38px] w-auto max-w-[260px]"
          >
            <option value="">Todas</option>
            {subjects.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {q.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-[104px]" />
          ))}
        </div>
      ) : q.isError || !d ? (
        <PixelPanel>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </PixelPanel>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Kpi
              icon="target"
              label="Questões Resolvidas"
              value={d.questionsAnswered == null ? '—' : String(d.questionsAnswered)}
              note={d.questionsAnswered ? `no período de ${d.periodDays} dias` : 'Nenhuma questão no período'}
              tone="bg-[#1f4b33]"
            />
            <Kpi
              icon="star"
              label="Taxa de Acerto"
              value={d.accuracy == null ? '—' : `${(d.accuracy * 100).toFixed(1)}%`}
              note={d.accuracy == null ? 'Sem avaliações no período' : 'acertos ÷ respondidas'}
              tone="bg-[#23336b]"
            />
            <Kpi
              icon="warning"
              label="Erros"
              value={d.wrong == null ? '—' : String(d.wrong)}
              note="viram monstros no Bestiário"
              tone="bg-[#6b2326]"
            />
            <Kpi
              icon="hourglass"
              label="Horas de Estudo"
              value={
                d.studyMinutes == null
                  ? '—'
                  : d.studyMinutes >= 60
                    ? `${Math.floor(d.studyMinutes / 60)}h${String(d.studyMinutes % 60).padStart(2, '0')}`
                    : `${d.studyMinutes}min`
              }
              note="estimadas por etapas e avaliações"
              tone="bg-[#2b3253]"
            />
            <Kpi
              icon="scroll"
              label="Conteúdo do Edital"
              value={d.topicsTotal ? `${coverage}%` : '—'}
              note={
                d.topicsTotal
                  ? `${d.topicsStudied} de ${d.topicsTotal} tópicos estudados`
                  : 'Importe o edital'
              }
              tone="bg-[#24404a]"
            />
            <Kpi
              icon="wizard"
              label="Consultas ao Oráculo"
              value={String(d.oracleQuestions)}
              note={`${d.oracleDays} dia(s) · sequência de ${d.oracleStreak}`}
              tone="bg-[#4a2f7a]"
            />
          </ul>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,0.9fr)]">
            <ParchmentCard title="Evolução de Desempenho" icon="chart" ribbon="violet">
              {d.weekly.some((w) => w.accuracy !== null) ? (
                <>
                  <Line data={d.weekly} />
                  <p className="flex items-center gap-2 text-xs text-ink-soft">
                    <span className="h-3 w-3 border-2 border-outline bg-blue" /> Taxa de acerto por semana
                    (semanas sem questões ficam em branco).
                  </p>
                </>
              ) : (
                <>
                  <Bars data={d.oracleByDay} />
                  <p className="flex items-center gap-2 text-xs text-ink-soft">
                    <span className="h-3 w-3 border-2 border-outline bg-blue" /> Consultas ao Oráculo por dia.
                    A curva de acertos aparece quando houver questões respondidas.
                  </p>
                </>
              )}
            </ParchmentCard>
            <ParchmentCard title="Pontos de Atenção" icon="warning" ribbon="ruby">
              {d.attention.length ? (
                <ul className="flex flex-col gap-1.5">
                  {d.attention.map((x) => (
                    <li key={x.label}>
                      <Link
                        to={x.href}
                        className="flex items-start gap-2 border-2 border-parchment-3 bg-paper-soft p-2 hover:border-gold-dark"
                      >
                        <PixelIcon name="warning" size={20} className="shrink-0" />
                        <span>
                          <b>{x.label}</b>
                          <span className="block text-xs text-ink-soft">{x.detail}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  tone="parchment"
                  icon="target"
                  title="Nada urgente"
                  description="Pontos de atenção surgem de dados reais: disciplinas abaixo de 70% de acerto, revisões devidas e aulas paradas."
                />
              )}
            </ParchmentCard>
            <PixelPanel title="Conquistas Recentes" icon="trophy">
              {dash.data?.achievements.length ? (
                <div className="flex flex-col gap-2">
                  {dash.data.achievements.map((a) => (
                    <AchievementBadge key={a.code} title={a.title} earnedAt={a.earnedAt} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon="chest"
                  title="Baú ainda vazio"
                  description="Conquistas vêm de marcos reais de estudo."
                />
              )}
            </PixelPanel>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,0.9fr)]">
            <ParchmentCard title="Desempenho por Disciplina" icon="books" ribbon="violet">
              {shown.length === 0 ? (
                <EmptyState
                  tone="parchment"
                  icon="scroll"
                  title="Sem programa aprovado"
                  description="Aprove o edital no Arquivo Real."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left font-display text-xs text-ink-soft">
                        <th className="py-1">Disciplina</th>
                        <th>Acerto</th>
                        <th>Questões no edital</th>
                        <th className="w-[30%]">Progresso no edital</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((s) => (
                        <tr key={s.name} className="border-t border-parchment-3">
                          <td className="py-1.5 font-semibold">{s.name}</td>
                          <td className="font-display font-bold">
                            {s.accuracy == null ? '—' : `${Math.round(s.accuracy * 100)}%`}
                            {s.answered ? (
                              <span className="block text-[0.65rem] font-normal">{s.answered} resp.</span>
                            ) : null}
                          </td>
                          <td>{s.questions ?? '—'}</td>
                          <td>
                            <span className="flex items-center gap-1.5">
                              <span className="pixel-bar h-2.5 flex-1" aria-hidden="true">
                                <span
                                  className="bg-emerald"
                                  style={{ width: `${s.topics ? (s.topicsCovered / s.topics) * 100 : 0}%` }}
                                />
                              </span>
                              <span className="text-xs">
                                {s.topicsCovered}/{s.topics}
                              </span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </ParchmentCard>
            <ParchmentCard title="Distribuição de Erros" icon="slime" ribbon="ruby">
              {subjects.some((x) => x.wrong) ? (
                <ul className="flex flex-col gap-1">
                  {[...subjects]
                    .filter((x) => x.wrong)
                    .sort((a, b) => b.wrong - a.wrong)
                    .map((x) => (
                      <li key={x.name} className="flex items-center gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate font-semibold">{x.name}</span>
                        <span className="pixel-bar h-3 w-1/3" aria-hidden="true">
                          <span
                            className="bg-ruby"
                            style={{ width: `${(x.wrong / Math.max(1, d.wrong ?? 1)) * 100}%` }}
                          />
                        </span>
                        <b className="w-8 text-right">{x.wrong}</b>
                      </li>
                    ))}
                </ul>
              ) : (
                <EmptyState
                  tone="parchment"
                  icon="slime"
                  title="Nenhum erro registrado"
                  description="Erros em avaliações e treinos aparecem aqui por disciplina."
                />
              )}
              <PixelLinkButton to="/app/erros" variant="secondary" icon="slime" full className="mt-2">
                Abrir o Bestiário
              </PixelLinkButton>
            </ParchmentCard>
            <ParchmentCard title="Recomendações do Oráculo" icon="wizard" ribbon="violet">
              <div className="flex gap-3">
                <OracleSprite scale={2.5} />
                <p className="text-sm">
                  Peça uma análise ao Oráculo com base no seu edital e na sua rotina. Com avaliações
                  registradas, as recomendações passam a usar seus acertos e erros.
                </p>
              </div>
              <PixelLinkButton
                to={oracleLink(
                  `Analise minha preparação: programa com ${d.topicsTotal} tópicos em ${subjects.length} disciplinas (${subjects
                    .map((s) => `${s.name}${s.questions != null ? ` ${s.questions} questões` : ''}`)
                    .join(
                      '; ',
                    )}). Fiz ${d.oracleQuestions} consultas nos últimos ${d.periodDays} dias. Quais pontos devo priorizar e como organizar revisões?`,
                )}
                variant="ai"
                icon="wizard"
                full
                className="mt-3"
              >
                Pedir análise ao Oráculo
              </PixelLinkButton>
            </ParchmentCard>
          </div>

          <div className="frame frame-gold-night mt-4 flex flex-col gap-3 md:flex-row md:items-center">
            <p className="flex items-center gap-2 font-display text-xl font-bold text-gold">
              <PixelIcon name="scroll" size={28} /> Próximas Metas
            </p>
            {[
              {
                label: 'Estudar 25% do edital',
                done: d.topicsStudied,
                total: Math.max(1, Math.ceil(d.topicsTotal * 0.25)),
              },
              { label: 'Consultar o Oráculo 5 dias seguidos', done: Math.min(d.oracleStreak, 5), total: 5 },
              { label: 'Resolver 100 questões', done: Math.min(100, d.questionsAnswered ?? 0), total: 100 },
            ].map((g) => (
              <div key={g.label} className="flex-1 border-2 border-parchment-3 bg-paper-soft p-2 text-ink">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <PixelIcon name={g.done >= g.total ? 'check' : 'target'} size={16} /> {g.label}
                </p>
                <div className="pixel-bar mt-1 h-3" aria-hidden="true">
                  <span
                    className="bg-emerald"
                    style={{ width: `${Math.min(100, (g.done / g.total) * 100)}%` }}
                  />
                </div>
                <p className="text-right text-xs">
                  {g.done} / {g.total}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
