/**
 * T80 — Missões (protótipo): abas Diárias / Semanais / Especiais, cartões com progresso e recompensa,
 * baú da semana (5 diárias resgatadas) e sequência de missões. Resgate idempotente no servidor;
 * tudo nasce de estudo real (aulas, questões, revisões, editais, simulados).
 */
import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { JourneyDto, MissionDto, MissionsDto, RewardDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { rewardText, useAction, useMissions } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { QuestCard } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { BoardTitle, Panel, PillTabs, weekdayShort } from '@/components/ui/Board';

type Tab = 'diarias' | 'semanais' | 'especiais' | 'todas';

function useClaim() {
  return useAction((code: string) => api<RewardDto>('/api/missions/claim', { body: { code } }), {
    success: (r) => rewardText(r) ?? 'Recompensa resgatada!',
  });
}

function MissionCard({ m, claim }: { m: MissionDto; claim: ReturnType<typeof useClaim> }) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 border-[3px] p-2',
        m.claimed
          ? 'border-emerald-dark bg-[#d9eedc]'
          : m.done
            ? 'border-gold-dark bg-gold/30'
            : m.available
              ? 'border-parchment-3 bg-paper-soft'
              : 'border-parchment-3 bg-[#e5dcc6] opacity-75',
      )}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-outline bg-parchment shadow-[inset_0_-3px_0_rgb(0_0_0_/_0.12)]">
        <PixelIcon name={m.icon} size={36} />
      </span>
      <div className="min-w-0 flex-1">
        <Link to={m.href} className="font-display text-lg leading-tight font-bold hover:underline">
          {m.title}
        </Link>
        <p className="text-sm text-ink-soft">
          {m.available ? m.description : `Ainda indisponível: ${m.description}`}
        </p>
        <div className="mt-1 flex items-center gap-2">
          <span
            className="pixel-bar block h-3 flex-1"
            role="img"
            aria-label={`Progresso: ${m.progress} de ${m.goal}`}
          >
            <span className="bg-emerald" style={{ width: `${(m.progress / m.goal) * 100}%` }} />
          </span>
          <span className="w-12 text-right font-display text-sm font-bold">
            {m.progress}/{m.goal}
          </span>
        </div>
      </div>
      <div className="flex w-24 shrink-0 flex-col items-end gap-0.5 font-display text-sm font-bold">
        <span className="flex items-center gap-1">
          <PixelIcon name="swords" size={18} />+{m.reward.xp} XP
        </span>
        <span className="flex items-center gap-1">
          <PixelIcon name="coin" size={18} />+{m.reward.coins}
        </span>
        {m.reward.crystals ? (
          <span className="flex items-center gap-1">
            <PixelIcon name="crystal" size={18} />+{m.reward.crystals}
          </span>
        ) : null}
      </div>
      <div className="w-32 shrink-0 text-center">
        {m.claimed ? (
          <span className="font-display text-sm font-bold text-emerald-dark">✓ Resgatada</span>
        ) : m.done ? (
          <PixelButton
            size="sm"
            variant="gold"
            icon="chest"
            loading={claim.isPending && claim.variables === m.code}
            onClick={() => claim.mutate(m.code)}
          >
            Resgatar
          </PixelButton>
        ) : (
          <PixelLinkButton to={m.href} size="sm" variant="ghost">
            Ir
          </PixelLinkButton>
        )}
      </div>
    </li>
  );
}

function WeeklyChest({ d, claim }: { d: MissionsDto; claim: ReturnType<typeof useClaim> }) {
  const c = d.chest;
  const ready = c.progress >= c.goal;
  return (
    <Panel icon="chest" title="Recompensas da Semana">
      <div className="flex flex-col items-center text-center">
        <PixelIcon
          name="chest"
          size={72}
          className={cn(ready && !c.claimed && 'animate-[float_2s_ease-in-out_infinite]')}
        />
        <p className="mt-1 font-semibold">
          Resgate {c.goal} missões diárias nesta semana para abrir o baú semanal!
        </p>
        <div className="mt-2 flex w-full items-center gap-2">
          <span className="pixel-bar block h-3.5 flex-1" role="img" aria-label={`${c.progress} de ${c.goal}`}>
            <span className="bg-emerald" style={{ width: `${(c.progress / c.goal) * 100}%` }} />
          </span>
          <span className="font-display font-bold">
            {c.progress}/{c.goal}
          </span>
        </div>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-3 font-display font-bold">
          <span className="text-xs text-muted">Recompensa:</span>
          <span className="flex items-center gap-1">
            <PixelIcon name="swords" size={20} />+{c.reward.xp} XP
          </span>
          <span className="flex items-center gap-1">
            <PixelIcon name="coin" size={20} />+{c.reward.coins}
          </span>
          <span className="flex items-center gap-1">
            <PixelIcon name="crystal" size={20} />+{c.reward.crystals}
          </span>
        </p>
        <div className="mt-2">
          {c.claimed ? (
            <span className="font-display font-bold text-emerald">✓ Baú desta semana aberto</span>
          ) : (
            <PixelButton
              variant="gold"
              icon="chest"
              disabled={!ready}
              loading={claim.isPending && claim.variables === 'bau_semanal'}
              onClick={() => claim.mutate('bau_semanal')}
            >
              {ready ? 'Abrir o baú' : 'Baú trancado'}
            </PixelButton>
          )}
        </div>
      </div>
    </Panel>
  );
}

function MissionStreak({ d }: { d: MissionsDto }) {
  return (
    <Panel icon="flame" title="Sequência de Missões">
      <ol className="grid grid-cols-7 gap-1" aria-label="Dias da semana com missão resgatada">
        {d.streak.week.map((w) => (
          <li
            key={w.date}
            className={cn(
              'flex flex-col items-center border-2 py-1 text-xs font-bold',
              w.today ? 'border-gold bg-blue-dark' : 'border-gold-dark/60 bg-night-deep',
              w.future && 'opacity-60',
            )}
            aria-label={`${weekdayShort(w.date)}: ${w.claimed ? 'missão resgatada' : w.future ? 'ainda não chegou' : 'sem resgate'}`}
          >
            {weekdayShort(w.date)}
            <span
              className={cn(
                'mt-0.5 flex h-6 w-6 items-center justify-center border-2 border-outline',
                w.claimed ? 'bg-emerald' : 'bg-surface-3',
              )}
            >
              {w.claimed ? <PixelIcon name="check" size={16} /> : w.future ? '+' : ''}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 flex items-center justify-center gap-2 font-display text-xl font-bold text-gold">
        <PixelIcon name="flame" size={28} />
        {d.streak.current} {d.streak.current === 1 ? 'dia' : 'dias'} de sequência
      </p>
      <p className="text-center text-sm text-muted">
        Melhor sequência: {d.streak.best} {d.streak.best === 1 ? 'dia' : 'dias'}. Descansar não zera nada além
        da contagem.
      </p>
    </Panel>
  );
}

export function MissionsPage() {
  useDocumentTitle('Missões');
  const q = useMissions();
  const j = useQuery({ queryKey: ['journey'], queryFn: () => api<JourneyDto>('/api/journey') });
  const claim = useClaim();
  const [tab, setTab] = useState<Tab>('diarias');
  if (q.isLoading) return <Skeleton className="h-[480px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const stop = j.data?.stops.find((s) => s.status === 'current') ?? null;
  const list =
    tab === 'diarias'
      ? d.daily
      : tab === 'semanais'
        ? d.weekly
        : tab === 'especiais'
          ? d.special
          : [...d.daily, ...d.weekly, ...d.special];
  const hint =
    tab === 'semanais'
      ? 'Renovam toda segunda-feira. Contam aulas, questões e dias de estudo desta semana.'
      : tab === 'especiais'
        ? 'Marcos únicos da sua preparação: resgatáveis uma vez.'
        : 'Renovam todo dia (horário do seu fuso). Missões que dependem de algo que você ainda não tem ficam indisponíveis — sem penalidade.';

  return (
    <>
      <BoardTitle
        icon="flag"
        title="Missões"
        subtitle="Recompensas por estudo real — nunca por cliques."
        right={
          <span className="flex items-center gap-2 border-2 border-gold-dark bg-night-deep px-3 py-1 font-display font-bold text-parchment">
            <PixelIcon name="calendar" size={22} />
            {d.claimedCount} de {d.daily.length} resgatadas hoje
          </span>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <PillTabs<Tab>
          label="Tipo de missão"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'diarias', label: 'Diárias', count: d.daily.length, icon: 'calendar' },
            { id: 'semanais', label: 'Semanais', count: d.weekly.length, icon: 'trophy' },
            { id: 'especiais', label: 'Especiais', count: d.special.length, icon: 'star' },
          ]}
        />
        <span className="ml-auto">
          <PillTabs<Tab>
            label="Ver todas"
            value={tab}
            onChange={setTab}
            items={[{ id: 'todas', label: 'Todas as Missões', icon: 'flag' }]}
          />
        </span>
      </div>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className="frame frame-parchment" aria-label="Lista de missões">
          <ul className="flex flex-col gap-2">
            {list.map((m) => (
              <MissionCard key={m.code} m={m} claim={claim} />
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-soft">{hint}</p>
        </section>
        <div className="flex flex-col gap-3">
          <WeeklyChest d={d} claim={claim} />
          <MissionStreak d={d} />
          {stop ? (
            <section className="frame frame-gold-night text-parchment">
              <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
                <PixelIcon name="map" size={24} /> Missão da Jornada: {stop.title}
              </h2>
              <ul className="flex flex-col gap-1.5">
                {stop.missions.map((m) => (
                  <li key={m.title}>
                    <QuestCard title={m.title} done={m.done} available={m.available} href={m.href} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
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
