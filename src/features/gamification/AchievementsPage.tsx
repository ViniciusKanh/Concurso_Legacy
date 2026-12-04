import { errorMessage } from '@/lib/api';
import { useAchievements } from '@/lib/academia';
import { useDashboard } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { CurrencyDisplay } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { civil } from '@/features/academia/kit';

/** T82 — Salão de Conquistas: marcos reais e verificáveis (progresso transparente). */
export function AchievementsPage() {
  useDocumentTitle('Conquistas');
  const q = useAchievements();
  const dash = useDashboard();
  if (q.isLoading) return <Skeleton className="h-[480px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const list = q.data;
  const earned = list.filter((a) => a.earnedAt).length;
  const hero = dash.data?.hero;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-gold-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="trophy" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Salão de Conquistas</h1>
          <p className="text-muted">
            {earned} de {list.length} conquistadas
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <CurrencyDisplay kind="crystal" value={hero?.crystals ?? null} />
          <CurrencyDisplay kind="coin" value={hero?.coins ?? null} />
        </div>
        <p className="w-full text-xs text-muted">
          Moedas e cristais registram seu esforço e ainda não têm uso: a loja de itens cosméticos chegará numa
          próxima versão. São virtuais, sem valor real, e nenhum conteúdo de estudo depende deles.
        </p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((a) => {
          const got = !!a.earnedAt;
          return (
            <li
              key={a.code}
              className={cn(
                'frame flex flex-col items-center gap-2 text-center',
                got ? 'frame-gold-night text-parchment' : 'frame-stone text-parchment opacity-90',
              )}
            >
              <span
                className={cn(
                  'flex h-20 w-20 items-center justify-center rounded-full border-[4px] border-outline',
                  got
                    ? 'bg-gold shadow-[0_0_0_4px_var(--color-gold-dark),0_0_18px_var(--color-gold)]'
                    : 'bg-surface-3 grayscale',
                )}
              >
                <PixelIcon name={(a.icon as IconName) ?? 'trophy'} size={44} />
              </span>
              <p
                className={cn(
                  'font-display text-lg leading-tight font-bold',
                  got ? 'text-gold' : 'text-parchment',
                )}
              >
                {a.title}
              </p>
              <p className="text-sm text-muted">{a.description}</p>
              {got ? (
                <p className="flex items-center gap-1 text-sm font-bold text-emerald">
                  <PixelIcon name="check" size={18} /> Conquistada em {civil(a.earnedAt)}
                </p>
              ) : (
                <div className="w-full">
                  <span
                    className="pixel-bar block h-3"
                    aria-label={`${a.progress.current} de ${a.progress.goal}`}
                  >
                    <span
                      className="bg-violet"
                      style={{ width: `${(a.progress.current / a.progress.goal) * 100}%` }}
                    />
                  </span>
                  <p className="mt-1 font-display text-sm">
                    {a.progress.current} / {a.progress.goal}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
