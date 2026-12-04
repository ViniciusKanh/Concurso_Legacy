import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { AttemptDto, SimuladoSetupDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useAction, useSimuladoSetup } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Checkbox, FormField, Input } from '@/components/ui/Form';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { civil, pct, subjectIcon } from '@/features/academia/kit';

/** T63 — Simulados com formato do edital (distribuição proporcional, tempo e penalidade). */
export function SimuladosPage() {
  useDocumentTitle('Simulados');
  const q = useSimuladoSetup();
  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  return <SimuladosView d={q.data} />;
}

function SimuladosView({ d }: { d: SimuladoSetupDto }) {
  const nav = useNavigate();
  const initial = Math.max(10, Math.min(d.editalTotal ?? 20, d.bankTotal, 120));
  const [total, setTotal] = useState(initial);
  const [minutes, setMinutes] = useState(Math.min(360, Math.max(10, initial * 3)));
  const [penalty, setPenalty] = useState(d.suggestedPenalty);
  const [sel, setSel] = useState<string[]>(() => d.subjects.filter((s) => s.bank > 0).map((s) => s.id));
  const available = useMemo(
    () => (d?.subjects ?? []).filter((s) => sel.includes(s.id)).reduce((a, s) => a + s.bank, 0),
    [d, sel],
  );
  const start = useAction(
    () =>
      api<AttemptDto>('/api/simulados', {
        body: { total: Math.min(total, available), minutes, penalty, subjectIds: sel },
      }),
    { onDone: (a) => nav(`/app/questoes/${a.id}`) },
  );

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="target" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Simulados</h1>
          <p className="text-muted">Provas no formato do seu edital, com tempo real e correção comentada.</p>
        </div>
      </header>
      {!d.contest ? (
        <EmptyState
          icon="atlas"
          title="Defina seu concurso"
          action={
            <PixelLinkButton to="/app/concursos/novo" icon="flag">
              Cadastrar concurso
            </PixelLinkButton>
          }
        />
      ) : d.bankTotal < 10 ? (
        <EmptyState
          icon="scroll"
          title="Seu banco de questões ainda é pequeno"
          description={`Você tem ${d.bankTotal} questão(ões). Gere avaliações das aulas ou treinos na Arena (10 por vez) para montar simulados.`}
          action={
            <PixelLinkButton to="/app/questoes" icon="swords">
              Ir para a Arena
            </PixelLinkButton>
          }
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="frame frame-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
              <PixelIcon name="gear" size={26} /> Montar simulado — {d.contest.positionName}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={`Número de questões (máx. ${Math.min(120, available)})`}>
                {(f) => (
                  <Input
                    id={f.id}
                    aria-describedby={f.describedBy}
                    type="number"
                    min={10}
                    max={Math.min(120, available)}
                    value={total}
                    onChange={(e) => setTotal(Number(e.target.value))}
                  />
                )}
              </FormField>
              <FormField
                label="Duração (minutos)"
                hint={d.durationNote ?? 'Sugestão: 3 minutos por questão.'}
              >
                {(f) => (
                  <Input
                    id={f.id}
                    aria-describedby={f.describedBy}
                    type="number"
                    min={10}
                    max={360}
                    value={minutes}
                    onChange={(e) => setMinutes(Number(e.target.value))}
                  />
                )}
              </FormField>
            </div>
            <div className="mt-2">
              <Checkbox
                label="Uma errada anula uma certa (penalidade)"
                checked={penalty}
                onChange={(e) => setPenalty(e.target.checked)}
              />
              {d.penaltyNote ? (
                <p className="mt-1 text-xs text-ink-soft">Regra encontrada no edital: {d.penaltyNote}</p>
              ) : null}
            </div>
            <p className="mt-3 mb-1 font-display font-bold">
              Disciplinas (distribuição proporcional ao edital)
            </p>
            <ul className="grid gap-1 sm:grid-cols-2">
              {d.subjects.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft px-2 py-1"
                >
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[var(--color-gold-dark)]"
                    checked={sel.includes(s.id)}
                    disabled={s.bank === 0}
                    aria-label={s.name}
                    onChange={(e) =>
                      setSel((x) => (e.target.checked ? [...x, s.id] : x.filter((y) => y !== s.id)))
                    }
                  />
                  <PixelIcon name={subjectIcon(s.name)} size={20} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{s.name}</span>
                  <span className="text-xs text-ink-soft">
                    {s.editalQuestions ? `${s.editalQuestions} no edital · ` : ''}
                    {s.bank} no banco
                  </span>
                </li>
              ))}
            </ul>
            <PixelButton
              size="lg"
              icon="hourglass"
              className="mt-3"
              disabled={available < 10 || total < 10}
              loading={start.isPending}
              onClick={() => start.mutate(undefined)}
            >
              Iniciar simulado ({Math.min(total, available)} questões · {minutes} min)
            </PixelButton>
          </section>
          <aside className="flex flex-col gap-3">
            <section className="frame frame-violet flex gap-3 text-parchment">
              <OracleSprite scale={3} className="shrink-0" />
              <p className="text-sm">
                O simulado usa somente questões do seu banco (avaliações e treinos), proporcionais às questões
                de cada disciplina no edital
                {d.editalTotal ? ` (${d.editalTotal} no total)` : ''}. Durante o simulado o Oráculo fica em
                silêncio.
              </p>
            </section>
            <section className="frame frame-parchment">
              <h2 className="mb-2 font-display text-lg font-bold">Histórico</h2>
              {d.history.length === 0 ? (
                <p className="text-sm text-ink-soft">Nenhum simulado feito.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {d.history.map((h) => (
                    <li key={h.id} className="flex items-center gap-2">
                      <PixelIcon name={h.submittedAt ? 'check' : 'hourglass'} size={18} />
                      <span className="flex-1">{civil(h.startedAt)}</span>
                      {h.submittedAt ? (
                        <Link
                          to={`/app/questoes/${h.id}/resultado`}
                          className="font-display font-bold underline"
                        >
                          {pct(h.scorePct)}
                        </Link>
                      ) : (
                        <Link to={`/app/questoes/${h.id}`} className="underline">
                          continuar
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
