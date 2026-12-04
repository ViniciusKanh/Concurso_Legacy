import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { AttemptDto, LessonDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useAction, useArena } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { AiWorking, civil, pct, subjectIcon } from '@/features/academia/kit';

const KIND = { licao: 'Avaliação', treino: 'Treino', simulado: 'Simulado', revisao: 'Bestiário' } as const;

/** T60 — Arena de Questões: avaliações das aulas, treinos por disciplina e histórico. */
export function ArenaPage() {
  useDocumentTitle('Arena de Questões');
  const q = useArena();
  const nav = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const start = useAction(
    (lessonId: string) => api<AttemptDto>(`/api/lessons/${lessonId}/attempt`, { method: 'POST' }),
    {
      onDone: (a) => nav(`/app/questoes/${a.id}`),
    },
  );
  const genQuiz = useAction(
    (lessonId: string) => {
      setBusy(lessonId);
      return api<LessonDto>(`/api/lessons/${lessonId}/quiz`, { method: 'POST' });
    },
    {
      success: () => 'Avaliação pronta!',
      failure: (l) => (l.quizStatus === 'failed' ? (l.quizError ?? 'Falha ao gerar.') : null),
      onDone: () => setBusy(null),
      onFail: () => setBusy(null),
    },
  );
  const practice = useAction(
    (subjectId: string) => api<AttemptDto>('/api/arena/practice', { body: { subjectId, count: 10 } }),
    {
      onDone: (a) => nav(`/app/questoes/${a.id}`),
    },
  );
  const gen = useAction(
    (subjectId: string) => {
      setBusy(subjectId);
      return api<{ created: number }>('/api/arena/generate', { body: { subjectId } });
    },
    {
      success: (o) => `${o.created} questões inéditas no seu banco!`,
      onDone: () => setBusy(null),
      onFail: () => setBusy(null),
    },
  );

  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const acc = d.totals.answered ? d.totals.correct / d.totals.answered : null;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="swords" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Arena de Questões</h1>
          <p className="text-muted">Cada questão é um passo rumo à posse.</p>
        </div>
        <ul className="ml-auto grid grid-cols-3 gap-2 text-center text-parchment">
          {(
            [
              ['scroll', d.totals.bank, 'no banco'],
              ['target', d.totals.answered, 'respondidas'],
              ['star', pct(acc), 'de acerto'],
            ] as const
          ).map(([icon, v, l]) => (
            <li key={l} className="frame frame-sm flex flex-col items-center bg-surface px-3">
              <PixelIcon name={icon} size={24} />
              <b className="font-display text-xl">{v}</b>
              <span className="text-xs">{l}</span>
            </li>
          ))}
        </ul>
      </header>

      {d.open.length ? (
        <section className="frame frame-violet mb-3 text-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
            <PixelIcon name="hourglass" size={24} /> Em andamento
          </h2>
          <ul className="flex flex-col gap-1">
            {d.open.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                <span className="flex-1 truncate">{a.title}</span>
                <PixelLinkButton to={`/app/questoes/${a.id}`} size="sm" icon="arrowright">
                  Continuar
                </PixelLinkButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="frame frame-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
            <PixelIcon name="trophy" size={28} /> Avaliações das Aulas
          </h2>
          {d.assessments.length === 0 ? (
            <EmptyState
              tone="parchment"
              icon="books"
              title="Nenhuma aula escrita ainda"
              description="Cada aula gerada na Academia ganha uma avaliação de 10 questões."
              action={
                <PixelLinkButton to="/app/academia" icon="cap">
                  Ir para a Academia
                </PixelLinkButton>
              }
            />
          ) : (
            <ul className="flex max-h-[520px] flex-col gap-1.5 overflow-y-auto">
              {d.assessments.map((x) => (
                <li
                  key={x.lessonId}
                  className="flex flex-wrap items-center gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
                >
                  <PixelIcon name={subjectIcon(x.subjectName)} size={26} />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/app/academia/aula/${x.lessonId}`}
                      className="block truncate font-semibold hover:underline"
                    >
                      {x.title}
                    </Link>
                    <p className="truncate text-xs text-ink-soft">
                      {x.subjectName} · {x.moduleTitle}
                    </p>
                  </div>
                  {x.bestScore !== null ? (
                    <span
                      className={cn(
                        'border-2 border-outline px-2 font-display font-bold',
                        x.bestScore >= 0.8 ? 'bg-emerald' : 'bg-gold',
                      )}
                    >
                      {pct(x.bestScore)}
                    </span>
                  ) : null}
                  {x.quizStatus === 'ready' ? (
                    <PixelButton
                      size="sm"
                      icon="swords"
                      loading={start.isPending && start.variables === x.lessonId}
                      onClick={() => start.mutate(x.lessonId)}
                    >
                      {x.openAttemptId ? 'Continuar' : x.bestScore !== null ? 'Refazer' : 'Iniciar'}
                    </PixelButton>
                  ) : busy === x.lessonId || x.quizStatus === 'generating' ? (
                    <span className="flex items-center gap-1 text-sm font-bold">
                      <PixelIcon name="hourglass" size={18} className="anim-float" /> Gerando…
                    </span>
                  ) : (
                    <PixelButton
                      size="sm"
                      variant="ai"
                      icon="wizard"
                      onClick={() => genQuiz.mutate(x.lessonId)}
                    >
                      Gerar avaliação
                    </PixelButton>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="frame frame-gold-night text-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold text-gold">
            <PixelIcon name="target" size={28} /> Treino por Disciplina
          </h2>
          {d.subjects.length === 0 ? (
            <EmptyState
              icon="scroll"
              title="Sem programa aprovado"
              description="Aprove o edital para treinar por disciplina."
            />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {d.subjects.map((s) => (
                <li key={s.id} className="border-2 border-surface-3 bg-surface-2 p-2">
                  <div className="flex items-center gap-2">
                    <PixelIcon name={subjectIcon(s.name)} size={24} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
                    <span className="text-xs">
                      {s.bank} no banco · {s.answered} resp. · {pct(s.accuracy)}
                    </span>
                  </div>
                  {busy === s.id ? (
                    <AiWorking
                      className="mt-2 !p-2"
                      title="O Examinador está elaborando questões"
                      detail="10 questões inéditas no estilo da banca."
                    />
                  ) : (
                    <div className="mt-1.5 flex gap-1.5">
                      <PixelButton
                        size="sm"
                        icon="swords"
                        disabled={s.bank < 5}
                        loading={practice.isPending && practice.variables === s.id}
                        onClick={() => practice.mutate(s.id)}
                      >
                        Treinar 10
                      </PixelButton>
                      <PixelButton size="sm" variant="ai" icon="wizard" onClick={() => gen.mutate(s.id)}>
                        Gerar 10 inéditas
                      </PixelButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="frame frame-parchment mt-3">
        <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
          <PixelIcon name="chart" size={26} /> Meus Resultados
        </h2>
        {d.recent.length === 0 ? (
          <p className="text-sm text-ink-soft">Nenhuma atividade entregue ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left font-display text-xs text-ink-soft">
                <tr>
                  <th className="py-1">Atividade</th>
                  <th>Tipo</th>
                  <th>Data</th>
                  <th>Acertos</th>
                  <th>Nota</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.recent.map((a) => (
                  <tr key={a.id} className="border-t-2 border-parchment-3">
                    <td className="max-w-[320px] truncate py-1.5 font-semibold">{a.title}</td>
                    <td>{KIND[a.kind]}</td>
                    <td>{civil(a.submittedAt)}</td>
                    <td>
                      {a.correct}/{a.total}
                    </td>
                    <td className="font-display font-bold">{pct(a.scorePct)}</td>
                    <td>
                      <Link to={`/app/questoes/${a.id}/resultado`} className="underline">
                        Correção
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
