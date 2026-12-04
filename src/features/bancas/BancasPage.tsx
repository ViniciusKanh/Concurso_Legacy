import { Link, useNavigate } from 'react-router';
import type { BoardDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useAction, useBoard } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { AiWorking, civil, pct, subjectIcon } from '@/features/academia/kit';

const BAR = ['bg-ruby', 'bg-blue', 'bg-emerald', 'bg-violet', 'bg-gold', 'bg-[#4fd1c5]', 'bg-surface-3'];
const STYLE_ICON: IconName[] = ['check', 'scroll', 'scales', 'bulb', 'warning', 'target', 'eye', 'star'];

/** T30 — Inteligência de Bancas: perfil pesquisado com fontes, provas anteriores verificadas e incidência do edital. */
export function BancasPage() {
  useDocumentTitle('Inteligência de Bancas');
  const q = useBoard();
  const nav = useNavigate();
  const research = useAction(() => api<BoardDto>('/api/bancas/research', { method: 'POST' }), {
    success: () => 'Pesquisa da banca concluída com fontes.',
    failure: (b) => (b.report?.status === 'failed' ? (b.report.error ?? 'Falha na pesquisa.') : null),
  });

  if (q.isLoading) return <Skeleton className="h-[560px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const rep = d.report;
  const r = rep?.report ?? null;
  const working = research.isPending || rep?.status === 'generating';
  const ranked = [...d.incidence].sort((a, b) => (b.share ?? 0) - (a.share ?? 0));

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="eye" size={38} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
          Inteligência de Bancas e Provas Anteriores
        </h1>
        {d.contest ? (
          <p className="frame frame-sm ml-auto flex items-center gap-2 bg-surface font-display text-parchment">
            <PixelIcon name="temple" size={22} /> Atlas dos Concursos › Bancas ›{' '}
            <span className="text-gold">{d.contest.boardName ?? '—'}</span>
          </p>
        ) : null}
      </header>

      {!d.contest ? (
        <EmptyState
          icon="atlas"
          title="Defina seu concurso principal"
          action={
            <PixelLinkButton to="/app/concursos/novo" icon="flag">
              Cadastrar concurso
            </PixelLinkButton>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1fr)_340px]">
            <aside className="flex flex-col gap-3">
              <section className="frame frame-parchment">
                <p className="mb-2 bg-surface px-2 py-1 font-display font-bold text-gold">
                  Banca Selecionada
                </p>
                <div className="flex items-center gap-2 border-[3px] border-gold-dark bg-gold/30 p-3">
                  <PixelIcon name="temple" size={36} />
                  <span className="font-display text-2xl leading-tight font-bold">
                    {d.contest.boardName ?? 'Banca não informada'}
                  </span>
                </div>
                <p className="mt-2 text-sm">
                  {d.contest.agency} — {d.contest.positionName}
                </p>
                {d.contest.boardName ? (
                  <PixelButton
                    variant="ai"
                    icon="eye"
                    full
                    className="mt-3"
                    loading={working}
                    onClick={() => research.mutate(undefined)}
                  >
                    {r ? 'Atualizar pesquisa' : 'Pesquisar a banca'}
                  </PixelButton>
                ) : (
                  <PixelLinkButton to="/app/editais" variant="secondary" icon="scroll" full className="mt-3">
                    Aprovar edital para identificar a banca
                  </PixelLinkButton>
                )}
                {rep ? (
                  <p className="mt-2 text-xs text-ink-soft">
                    Última pesquisa: {civil(rep.updatedAt)}
                    {rep.model ? ` · ${rep.model}` : ''}
                  </p>
                ) : null}
              </section>
              <section className="frame frame-gold-night text-parchment">
                <h2 className="mb-1 font-display font-bold text-gold">Regras do edital</h2>
                {d.rules.length ? (
                  <ul className="space-y-1 text-xs">
                    {d.rules.slice(0, 8).map((x) => (
                      <li key={x.label + x.value}>
                        <b>{x.label}:</b> {x.value}{' '}
                        {x.page ? <span className="text-muted">(p. {x.page})</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">Sem regras extraídas do edital.</p>
                )}
              </section>
            </aside>

            <div className="flex min-w-0 flex-col gap-3">
              <section className="frame frame-parchment flex flex-wrap items-center gap-3">
                <span className="flex h-20 w-20 items-center justify-center border-[3px] border-outline bg-paper-soft">
                  <PixelIcon name="temple" size={52} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-2xl font-bold">
                    Perfil da Banca — {d.contest.boardName ?? '—'}
                  </h2>
                  <p className="text-sm">{r?.fullName || 'Pesquise a banca para ver o perfil com fontes.'}</p>
                  {r?.examFormat ? (
                    <p className="mt-1 inline-flex items-center gap-1 border-2 border-outline bg-gold px-2 text-sm font-bold">
                      <PixelIcon name="check" size={16} /> {r.examFormat}
                    </p>
                  ) : null}
                </div>
                <PixelIcon name="castle" size={56} className="hidden md:block" />
              </section>

              {working ? (
                <AiWorking
                  title="O Explorador está pesquisando a banca na web"
                  detail="Busca do Google com fontes registradas; provas só entram com link verificado."
                />
              ) : rep?.status === 'failed' ? (
                <p className="frame frame-sm frame-parchment text-sm text-ruby-dark">{rep.error}</p>
              ) : null}

              <section className="frame frame-gold-night text-parchment">
                <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold text-gold">
                  <PixelIcon name="chart" size={26} /> Estatísticas
                </h2>
                <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {(
                    [
                      ['scroll', d.editalTotal ?? '—', 'Questões no edital'],
                      ['books', d.incidence.length, 'Disciplinas'],
                      ['atlas', rep?.sources.length ?? 0, 'Fontes consultadas'],
                      ['calendar', r?.pastExams.length ?? 0, 'Provas verificadas'],
                    ] as const
                  ).map(([icon, v, l]) => (
                    <li
                      key={l}
                      className="flex flex-col items-center border-2 border-gold-dark bg-parchment p-2 text-ink"
                    >
                      <PixelIcon name={icon} size={30} />
                      <b className="font-display text-3xl">{v}</b>
                      <span className="text-xs">{l}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="frame frame-parchment">
                <h2 className="mb-1 flex items-center gap-2 font-display text-xl font-bold">
                  <PixelIcon name="chart" size={26} /> Incidência por Disciplina
                </h2>
                <p className="mb-2 text-xs text-ink-soft">
                  Distribuição de questões no edital aprovado (dado oficial, calculado pelo sistema).
                </p>
                {ranked.some((x) => x.share !== null) ? (
                  <ul className="flex flex-col gap-1">
                    {ranked.map((x, i) => (
                      <li key={x.subjectId} className="flex items-center gap-2 text-sm">
                        <PixelIcon name={subjectIcon(x.name)} size={18} />
                        <span className="w-44 shrink-0 truncate font-semibold">{x.name}</span>
                        <span className="pixel-bar h-3.5 flex-1" aria-hidden="true">
                          <span
                            className={BAR[i % BAR.length]}
                            style={{ width: `${(x.share ?? 0) * 100}%` }}
                          />
                        </span>
                        <span className="w-24 text-right font-display font-bold">
                          {pct(x.share, 1)}{' '}
                          {x.questions !== null ? (
                            <span className="text-xs font-normal">({x.questions})</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-soft">
                    O edital não informa o número de questões por disciplina.
                  </p>
                )}
              </section>
            </div>

            <aside className="flex flex-col gap-3">
              <section className="frame frame-parchment">
                <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
                  <PixelIcon name="target" size={26} /> Estilo de Cobrança
                </h2>
                {r?.styleBullets.length ? (
                  <ul className="space-y-1 text-sm">
                    {r.styleBullets.map((b, i) => (
                      <li key={b} className="flex gap-2">
                        <PixelIcon
                          name={STYLE_ICON[i % STYLE_ICON.length]!}
                          size={18}
                          className="mt-0.5 shrink-0"
                        />{' '}
                        {b}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-ink-soft">Disponível após a pesquisa.</p>
                )}
              </section>
              <section className="frame frame-parchment">
                <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
                  <PixelIcon name="books" size={26} /> Assuntos Recorrentes
                </h2>
                {r?.recurringTopics.length ? (
                  <ol className="space-y-1 text-sm">
                    {r.recurringTopics.map((t, i) => (
                      <li key={t.topic} className="flex gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-outline bg-gold font-display font-bold">
                          {i + 1}
                        </span>
                        <span>
                          <b>{t.topic}</b>
                          {t.note ? <span className="block text-xs text-ink-soft">{t.note}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-ink-soft">
                    Disponível após a pesquisa. Sem percentuais inventados.
                  </p>
                )}
              </section>
              <section className="frame frame-gold-night text-parchment">
                <h2 className="mb-2 font-display font-bold text-gold">Seu desempenho</h2>
                {d.performance.filter((p) => p.answered).length ? (
                  <ul className="space-y-1 text-sm">
                    {d.performance
                      .filter((p) => p.answered)
                      .map((p) => (
                        <li key={p.subjectId} className="flex justify-between gap-2">
                          <span className="truncate">{p.name}</span>
                          <b className={cn((p.accuracy ?? 0) >= 0.7 ? 'text-emerald' : 'text-ruby')}>
                            {pct(p.accuracy)}
                          </b>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">Sem questões respondidas ainda.</p>
                )}
              </section>
            </aside>
          </div>

          <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <section className="frame frame-parchment min-w-0">
              <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
                <PixelIcon name="scroll" size={26} /> Provas Anteriores ({r?.pastExams.length ?? 0})
              </h2>
              {r?.pastExams.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left font-display text-xs text-ink-soft">
                      <tr>
                        <th className="py-1">Concurso / Órgão</th>
                        <th>Cargo</th>
                        <th>Ano</th>
                        <th>Fonte</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.pastExams.map((e) => (
                        <tr key={e.url} className="border-t-2 border-parchment-3">
                          <td className="py-1.5 font-semibold">{e.agency}</td>
                          <td>{e.position}</td>
                          <td>{e.year ?? '—'}</td>
                          <td>
                            <a
                              href={e.url}
                              target="_blank"
                              rel="noopener noreferrer nofollow"
                              className="inline-flex items-center gap-1 border-2 border-outline bg-blue-dark px-2 text-xs font-bold text-parchment"
                            >
                              <PixelIcon name="eye" size={14} /> Visualizar ↗
                            </a>{' '}
                            <Link
                              to="/app/bancas/provas"
                              className="inline-flex items-center gap-1 border-2 border-outline bg-emerald-dark px-2 text-xs font-bold text-parchment"
                            >
                              <PixelIcon name="chart" size={14} /> Analisar
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-ink-soft">
                  {r
                    ? 'Nenhuma prova com link verificável foi encontrada nas fontes consultadas.'
                    : 'Pesquise a banca para listar provas anteriores com links das fontes.'}
                  {rep?.droppedExams
                    ? ` (${rep.droppedExams} item(ns) descartado(s) por não ter fonte verificada.)`
                    : ''}
                </p>
              )}
              {rep?.sources.length ? (
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer font-bold">
                    Fontes consultadas ({rep.sources.length})
                  </summary>
                  <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
                    {rep.sources.map((s) => (
                      <li key={s.uri}>
                        <a
                          href={s.uri}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="underline"
                        >
                          {s.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                  {rep.queries.length ? (
                    <p className="mt-1 text-ink-soft">Buscas: {rep.queries.join(' · ')}</p>
                  ) : null}
                </details>
              ) : null}
            </section>
            <section className="frame frame-parchment flex flex-col">
              <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
                <PixelIcon name="quill" size={26} /> Conclusão Estratégica
              </h2>
              <div className="flex flex-1 gap-3">
                <OracleSprite scale={3} className="shrink-0 self-end" />
                <div className="text-sm">
                  <p>
                    {r?.strategy ||
                      'Pesquise a banca para receber uma recomendação baseada nas fontes encontradas.'}
                  </p>
                  {r?.limitations ? (
                    <p className="mt-1 text-xs text-ink-soft">Limitações: {r.limitations}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-ink-soft">
                    Incidência histórica não garante cobrança futura.
                  </p>
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <PixelButton variant="ai" icon="chart" onClick={() => nav('/app/bancas/incidencia')}>
                  Mapa de Incidência
                </PixelButton>
                <PixelButton variant="secondary" icon="swords" onClick={() => nav('/app/questoes')}>
                  Treinar na Arena
                </PixelButton>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
