import { useNavigate } from 'react-router';
import type { AttemptDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useAction, useBestiary } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { civil } from '@/features/academia/kit';

const DIFF = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' } as const;

/** T64 — Bestiário de Erros: cada questão errada vira um monstro até ser acertada. */
export function BestiaryPage() {
  useDocumentTitle('Bestiário de Erros');
  const q = useBestiary();
  const nav = useNavigate();
  const fight = useAction(
    (subjectId?: string) => api<AttemptDto>('/api/arena/bestiary', { body: subjectId ? { subjectId } : {} }),
    {
      onDone: (a) => nav(`/app/questoes/${a.id}`),
    },
  );
  if (q.isLoading) return <Skeleton className="h-[480px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const max = Math.max(1, ...d.monsters.map((m) => m.count));

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-emerald-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="slime" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Bestiário de Erros</h1>
          <p className="text-muted">Cada erro é um monstro. Derrote-o acertando a questão de novo.</p>
        </div>
        <div className="ml-auto flex items-center gap-3 text-parchment">
          <span className="frame frame-sm flex items-center gap-2 bg-surface font-display">
            <PixelIcon name="slime" size={22} /> {d.items.length} à solta
          </span>
          <span className="frame frame-sm flex items-center gap-2 bg-surface font-display">
            <PixelIcon name="trophy" size={22} /> {d.defeated} derrotados
          </span>
          {d.items.length ? (
            <PixelButton
              variant="danger"
              icon="swords"
              loading={fight.isPending}
              onClick={() => fight.mutate(undefined)}
            >
              Enfrentar todos
            </PixelButton>
          ) : null}
        </div>
      </header>

      {d.items.length === 0 ? (
        <EmptyState
          icon="trophy"
          title={d.defeated ? 'Nenhum monstro à solta!' : 'O Bestiário está vazio'}
          description={
            d.defeated
              ? `Você já derrotou ${d.defeated} monstro(s). Continue treinando na Arena.`
              : 'Questões que você errar em avaliações, treinos e simulados aparecem aqui para revisão direcionada.'
          }
          action={
            <PixelLinkButton to="/app/questoes" icon="swords">
              Ir para a Arena
            </PixelLinkButton>
          }
        />
      ) : (
        <>
          <ul className="mb-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {d.monsters.map((m) => {
              const size = 36 + Math.round((m.count / max) * 36);
              return (
                <li key={m.subjectId} className="frame frame-parchment flex gap-3">
                  <div className="flex w-24 shrink-0 flex-col items-center justify-end">
                    <PixelIcon name="slime" size={size} className="anim-float" />
                    <span className="mt-1 h-2 w-16 rounded-full bg-ink/20" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-lg leading-tight font-bold">{m.subjectName}</h2>
                    <p className="text-sm">
                      <b className="text-ruby-dark">{m.count}</b> monstro(s)
                    </p>
                    <ul className="mt-1 text-xs text-ink-soft">
                      {m.topics.slice(0, 3).map((t) => (
                        <li key={t.topic} className="truncate">
                          • {t.topic} ({t.count})
                        </li>
                      ))}
                    </ul>
                    <PixelButton
                      size="sm"
                      variant="danger"
                      icon="swords"
                      className="mt-2"
                      onClick={() => fight.mutate(m.subjectId)}
                    >
                      Enfrentar
                    </PixelButton>
                  </div>
                </li>
              );
            })}
          </ul>
          <section className="frame frame-parchment">
            <h2 className="mb-2 font-display text-xl font-bold">Registro de criaturas</h2>
            <ul className="flex flex-col gap-1">
              {d.items.map((i) => (
                <li
                  key={i.questionId}
                  className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft px-2 py-1 text-sm"
                >
                  <PixelIcon name="slime" size={20} />
                  <span className="min-w-0 flex-1 truncate">{i.stem}</span>
                  <span className="hidden text-xs text-ink-soft md:inline">{i.subjectName}</span>
                  <span
                    className={cn(
                      'border-2 border-outline px-1 text-xs font-bold',
                      i.difficulty === 'dificil'
                        ? 'bg-ruby'
                        : i.difficulty === 'media'
                          ? 'bg-gold'
                          : 'bg-emerald',
                    )}
                  >
                    {DIFF[i.difficulty]}
                  </span>
                  <span className="w-20 text-right text-xs">
                    {i.timesWrong}× · {civil(i.lastWrongAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
