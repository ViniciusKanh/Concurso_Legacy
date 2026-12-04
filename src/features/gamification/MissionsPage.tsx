import { useQuery } from '@tanstack/react-query';
import type { JourneyDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useMissions } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { QuestCard } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { MissionList } from './MissionList';
import { civil } from '@/features/academia/kit';

/** T80 — Missões: diárias (resgate idempotente) e missões da jornada (marcos reais). */
export function MissionsPage() {
  useDocumentTitle('Missões');
  const q = useMissions();
  const j = useQuery({ queryKey: ['journey'], queryFn: () => api<JourneyDto>('/api/journey') });
  if (q.isLoading) return <Skeleton className="h-[480px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const stop = j.data?.stops.find((s) => s.status === 'current') ?? null;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="flag" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Missões</h1>
          <p className="text-muted">Recompensas por estudo real — nunca por cliques.</p>
        </div>
        <p className="frame frame-sm frame-parchment ml-auto font-display font-bold">
          {d.claimedCount} de {d.daily.length} resgatadas hoje ({civil(d.date)})
        </p>
      </header>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section className="frame frame-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
            <PixelIcon name="sun" size={26} /> Missões Diárias
          </h2>
          <MissionList missions={d.daily} />
          <p className="mt-2 text-xs text-ink-soft">
            Cada missão concluída rende +50 XP e +10 moedas, uma vez por dia. Missões que dependem de algo que
            você ainda não tem (ex.: flashcards) ficam indisponíveis — sem penalidade.
          </p>
        </section>
        <div className="flex flex-col gap-3">
          <section className="frame frame-gold-night text-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold text-gold">
              <PixelIcon name="map" size={26} /> Missão da Jornada
            </h2>
            {stop ? (
              <>
                <p className="mb-2 font-display text-lg">{stop.title}</p>
                <ul className="flex flex-col gap-1.5">
                  {stop.missions.map((m) => (
                    <li key={m.title}>
                      <QuestCard title={m.title} done={m.done} available={m.available} href={m.href} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm">Carregando a jornada…</p>
            )}
            <PixelLinkButton to="/app/jornada" variant="gold" icon="map" full className="mt-3">
              Abrir o Mapa da Jornada
            </PixelLinkButton>
          </section>
          <section className="frame frame-violet flex gap-3 text-parchment">
            <OracleSprite scale={3} className="shrink-0" />
            <p className="text-sm">
              Dica do Oráculo: missões são guias, não obrigações. Estudar com constância vale mais que
              completar tudo num só dia.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
