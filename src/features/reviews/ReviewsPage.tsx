import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { RewardDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { akeys, useAction, useDeck } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { civil, Meter, subjectIcon } from '@/features/academia/kit';

const GRADES = [
  { id: 'again', label: 'De novo', hint: 'volta hoje', cls: 'bg-ruby-dark' },
  { id: 'hard', label: 'Difícil', hint: 'intervalo curto', cls: 'bg-gold-dark' },
  { id: 'good', label: 'Bom', hint: 'intervalo normal', cls: 'bg-emerald-dark' },
  { id: 'easy', label: 'Fácil', hint: 'intervalo longo', cls: 'bg-blue-dark' },
] as const;

/** T66 — Revisões: flashcards das aulas com revisão espaçada (descanso não é penalizado). */
export function ReviewsPage() {
  useDocumentTitle('Revisões');
  const q = useDeck();
  const qc = useQueryClient();
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [session, setSession] = useState(0);
  const d = q.data;
  const card = d?.due[i] ?? null;
  const grade = useAction(
    (g: (typeof GRADES)[number]['id']) =>
      api<RewardDto & { nextDueOn: string }>(`/api/reviews/${card!.id}`, { body: { grade: g } }),
    {
      onDone: (r) => {
        setSession((s) => s + 1);
        setFlip(false);
        if (r.achievements.length) void qc.invalidateQueries({ queryKey: akeys.achievements });
        setI((x) => x + 1);
      },
    },
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || grade.isPending) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setFlip((f) => !f);
      } else if (flip && ['1', '2', '3', '4'].includes(e.key)) grade.mutate(GRADES[Number(e.key) - 1]!.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, flip, grade]);

  if (q.isLoading) return <Skeleton className="h-[480px]" />;
  if (q.isError || !d) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const left = Math.max(0, d.dueCount - i);
  const maxUp = Math.max(1, ...d.upcoming.map((u) => u.count));

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-violet-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="cycle" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Revisões</h1>
          <p className="text-muted">Flashcards das suas aulas com revisão espaçada.</p>
        </div>
        <div className="ml-auto flex gap-2 text-parchment">
          <span className="frame frame-sm flex items-center gap-2 bg-surface font-display">
            <PixelIcon name="cycle" size={22} /> {left} devidos
          </span>
          <span className="frame frame-sm flex items-center gap-2 bg-surface font-display">
            <PixelIcon name="check" size={22} /> {d.reviewedToday + session} hoje
          </span>
          <Link
            to="/app/erros"
            className="frame frame-sm flex items-center gap-2 bg-surface font-display hover:text-gold"
          >
            <PixelIcon name="slime" size={22} /> Bestiário
          </Link>
        </div>
      </header>

      {d.total === 0 ? (
        <EmptyState
          icon="cycle"
          title="Nenhum flashcard ainda"
          description="Cada aula escrita pelo Professor gera de 6 a 10 flashcards, que entram aqui no dia em que você estuda."
          action={
            <PixelLinkButton to="/app/academia" icon="cap">
              Estudar uma aula
            </PixelLinkButton>
          }
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section className="frame frame-parchment flex min-h-[380px] flex-col items-center justify-center gap-3">
            {card ? (
              <>
                <p className="flex items-center gap-2 text-sm text-ink-soft">
                  <PixelIcon name={subjectIcon(card.subjectName)} size={20} /> {card.subjectName} ·{' '}
                  <Link to={`/app/academia/aula/${card.lessonId}`} className="underline">
                    {card.lessonTitle}
                  </Link>
                </p>
                <button
                  type="button"
                  onClick={() => setFlip((f) => !f)}
                  aria-label={flip ? 'Mostrar a pergunta' : 'Mostrar a resposta'}
                  className={cn(
                    'flex min-h-[220px] w-full max-w-2xl flex-col items-center justify-center border-[4px] border-outline p-6 text-center shadow-[6px_6px_0_var(--color-outline)]',
                    flip ? 'bg-[#e3f2e6]' : 'bg-[#fff8e6]',
                  )}
                >
                  <span className="mb-2 font-display text-sm font-bold text-ink-soft">
                    {flip ? 'RESPOSTA' : 'PERGUNTA'}
                  </span>
                  <span className="text-xl leading-relaxed font-semibold">
                    {flip ? card.back : card.front}
                  </span>
                </button>
                {flip ? (
                  <div className="grid w-full max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">
                    {GRADES.map((g, k) => (
                      <button
                        key={g.id}
                        type="button"
                        disabled={grade.isPending}
                        onClick={() => grade.mutate(g.id)}
                        className={cn(
                          'flex flex-col items-center border-[3px] border-outline py-2 font-display font-bold text-parchment hover:brightness-110 disabled:opacity-60',
                          g.cls,
                        )}
                      >
                        <span className="text-lg">
                          {k + 1}. {g.label}
                        </span>
                        <span className="text-xs font-normal">{g.hint}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <PixelButton icon="eye" onClick={() => setFlip(true)}>
                    Mostrar resposta
                  </PixelButton>
                )}
                <p className="text-xs text-ink-soft">
                  Atalhos: Espaço vira o cartão; 1–4 avaliam. Cada revisão (exceto “De novo”) rende +2 XP.
                </p>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 text-center">
                <OracleSprite scale={4} />
                <p className="font-display text-xl font-bold">Revisões do dia concluídas!</p>
                <p className="text-sm text-ink-soft">
                  Próxima revisão: {d.nextDueOn ? civil(d.nextDueOn) : '—'}. Descansar também faz parte da
                  jornada.
                </p>
                <PixelButton variant="secondary" icon="cycle" onClick={() => (setI(0), void q.refetch())}>
                  Atualizar
                </PixelButton>
              </div>
            )}
          </section>
          <aside className="flex flex-col gap-3">
            <section className="frame frame-parchment">
              <h2 className="mb-2 font-display text-lg font-bold">Por disciplina</h2>
              {d.bySubject.map((s) => (
                <Meter
                  key={s.subjectName}
                  label={s.subjectName}
                  icon={subjectIcon(s.subjectName)}
                  value={s.total ? 1 - s.due / s.total : 0}
                  text={`${s.due}/${s.total}`}
                  className="py-0.5"
                />
              ))}
              <p className="mt-1 text-xs text-ink-soft">Barra = cartões em dia; número = devidos/total.</p>
            </section>
            <section className="frame frame-gold-night text-parchment">
              <h2 className="mb-2 font-display text-lg font-bold text-gold">Próximos 7 dias</h2>
              <ul className="flex h-28 items-end gap-1">
                {d.upcoming.map((u) => (
                  <li key={u.date} className="flex flex-1 flex-col items-center gap-1">
                    <span className="font-display text-xs">{u.count}</span>
                    <span
                      className="w-full border-2 border-outline bg-violet"
                      style={{ height: `${(u.count / maxUp) * 70 + 4}px` }}
                    />
                    <span className="text-[0.65rem]">
                      {u.date.slice(8)}/{u.date.slice(5, 7)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
