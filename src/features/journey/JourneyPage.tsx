import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { JourneyDto, JourneyStop } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useDashboard } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import mapUrl from '@/assets/scenes/journey-map.png';
import anchors from '@/assets/scenes/anchors.json';
import { cn } from '@/lib/cn';

const ICONS: Record<JourneyStop['key'], IconName> = {
  edital: 'scroll',
  plano: 'calendar',
  fundamentos: 'cap',
  disciplinas: 'books',
  questoes: 'swords',
  revisoes: 'cycle',
  simulados: 'target',
  reta_final: 'hourglass',
  aprovacao: 'trophy',
};
const MAP_W = anchors.journey.width;
const MAP_H = anchors.journey.height;
/** Lado do rótulo em relação ao marco (evita cobrir os desenhos do mapa). */
const LABEL_SIDE: Record<JourneyStop['key'], 'up' | 'down'> = {
  edital: 'down',
  plano: 'down',
  fundamentos: 'down',
  disciplinas: 'down',
  questoes: 'down',
  revisoes: 'down',
  simulados: 'down',
  reta_final: 'down',
  aprovacao: 'up',
};

function statusLabel(s: JourneyStop): string {
  if (s.status === 'done') return 'Concluído';
  if (s.status === 'current') return 'Em andamento';
  return s.release ? `Bloqueado · ${s.release}` : 'Bloqueado';
}

function JourneyMap({
  data,
  selected,
  onSelect,
  avatar,
}: {
  data: JourneyDto;
  selected: JourneyStop['key'];
  onSelect: (k: JourneyStop['key']) => void;
  avatar: Parameters<typeof HeroSprite>[0]['avatar'];
}) {
  const current = data.stops.find((s) => s.status === 'current') ?? data.stops[data.stops.length - 1]!;
  const [hx, hy] = anchors.journey.stops[current.key] as [number, number];
  return (
    <div className="frame frame-gold relative overflow-hidden p-0">
      <div className="relative w-full" style={{ aspectRatio: `${MAP_W} / ${MAP_H}` }}>
        <img
          src={mapUrl}
          alt=""
          aria-hidden="true"
          className="pixelated absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
        {/* herói na etapa atual */}
        <div
          className="decor pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full"
          style={{ left: `${(hx / MAP_W) * 100}%`, top: `${((hy + 4) / MAP_H) * 100}%`, width: '6.5%' }}
          aria-hidden="true"
        >
          <HeroSprite
            avatar={avatar}
            scale={1.6}
            className="h-auto w-full drop-shadow-[2px_2px_0_rgb(0_0_0_/_0.45)]"
          />
        </div>
        <ol className="absolute inset-0" aria-label="Etapas da jornada">
          {data.stops.map((s, i) => {
            const [x, y] = anchors.journey.stops[s.key] as [number, number];
            const up = LABEL_SIDE[s.key] === 'up';
            return (
              <li
                key={s.key}
                className="absolute z-20"
                style={{ left: `${(x / MAP_W) * 100}%`, top: `${(y / MAP_H) * 100}%` }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(s.key)}
                  aria-pressed={selected === s.key}
                  aria-label={`${i + 1}. ${s.title}: ${statusLabel(s)}`}
                  className={cn(
                    'absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 border-2 px-1.5 py-0.5 text-left whitespace-nowrap shadow-[2px_2px_0_var(--color-outline)] transition-transform hover:-translate-y-0.5 focus-visible:outline-4',
                    up ? 'bottom-2' : 'top-2',
                    s.status === 'done' && 'border-emerald-dark bg-[#1f4b33] text-parchment',
                    s.status === 'current' && 'border-gold bg-[#3a2c12] text-gold',
                    s.status === 'locked' && 'border-surface-3 bg-night/85 text-muted',
                    selected === s.key && 'ring-2 ring-gold-light',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center border-2 border-outline',
                      s.status === 'done'
                        ? 'bg-emerald'
                        : s.status === 'current'
                          ? 'bg-gold'
                          : 'bg-surface-2',
                    )}
                  >
                    <PixelIcon
                      name={s.status === 'done' ? 'check' : s.status === 'locked' ? 'lock' : ICONS[s.key]}
                      size={14}
                    />
                  </span>
                  <span className="hidden leading-none sm:block">
                    <span className="block font-display text-[0.78rem] font-bold">{s.title}</span>
                    <span className="block text-[0.62rem] opacity-85">{statusLabel(s)}</span>
                  </span>
                </button>
                <span
                  className={cn(
                    'absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 border-2 border-outline',
                    s.status === 'done'
                      ? 'bg-emerald'
                      : s.status === 'current'
                        ? 'bg-gold animate-pulse motion-reduce:animate-none'
                        : 'bg-parchment-3',
                  )}
                  aria-hidden="true"
                />
              </li>
            );
          })}
        </ol>
        {/* cartão do concurso sobre o mapa */}
        {data.contest ? (
          <div className="frame frame-sm frame-parchment absolute top-2 left-2 z-30 hidden max-w-[44%] text-ink md:block">
            <p className="flex items-center gap-1.5 font-display text-sm font-bold">
              <PixelIcon name="shield" size={18} /> <span className="truncate">{data.contest.agency}</span>
            </p>
            <p className="truncate text-xs">Cargo: {data.contest.positionName}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs">
              <PixelIcon name="calendar" size={14} />
              {data.contest.examDate
                ? `Prova: ${data.contest.examDate.split('-').reverse().join('/')}${data.contest.daysUntilExam !== null && data.contest.daysUntilExam >= 0 ? ` · faltam ${data.contest.daysUntilExam} dias` : ''}`
                : data.contest.isCurrent === false
                  ? 'Edital anterior · data da prova em aberto'
                  : 'Data da prova a definir'}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** T63 — Mapa da Jornada RPG: etapas reais da preparação sobre o mapa do reino. */
export function JourneyPage() {
  useDocumentTitle('Mapa da Jornada');
  const q = useQuery({ queryKey: ['journey'], queryFn: () => api<JourneyDto>('/api/journey') });
  const dashboard = useDashboard();
  const [picked, setPicked] = useState<JourneyStop['key'] | null>(null);
  const data = q.data;
  const current = useMemo(
    () => data?.stops.find((s) => s.status === 'current') ?? data?.stops[0] ?? null,
    [data],
  );
  const sel = data?.stops.find((s) => s.key === (picked ?? current?.key)) ?? null;
  const pct = data ? Math.round((data.progress.done / data.progress.total) * 100) : 0;

  return (
    <>
      <header className="frame frame-gold-night mb-4 flex flex-col gap-1 sm:flex-row sm:items-center">
        <span
          className="flex h-14 w-12 shrink-0 items-center justify-center bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold),0_0_0_2px_var(--color-outline)]"
          style={{ clipPath: 'polygon(0 0,100% 0,100% 70%,50% 100%,0 70%)' }}
        >
          <PixelIcon name="map" size={30} />
        </span>
        <h1 className="ml-2 text-2xl font-bold text-gold text-shadow-pixel sm:text-4xl">Mapa da Jornada</h1>
        <p className="font-display text-parchment sm:ml-3 sm:border-l-2 sm:border-parchment/40 sm:pl-3 sm:text-lg">
          Sua campanha rumo à aprovação no concurso!
        </p>
      </header>

      {q.isLoading ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="aspect-[16/9]" />
          <Skeleton className="h-[520px]" />
        </div>
      ) : q.isError || !data ? (
        <PixelPanel>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </PixelPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <JourneyMap
            data={data}
            selected={sel?.key ?? 'edital'}
            onSelect={setPicked}
            avatar={dashboard.data?.hero.avatar}
          />

          {sel ? (
            <PixelPanel
              title={sel.status === 'current' ? 'Etapa Atual' : 'Etapa'}
              icon="scroll"
              className="lg:row-span-2"
              bodyClassName="flex flex-col gap-3"
            >
              <div className="text-center">
                <p className="font-display text-2xl font-bold text-parchment">{sel.title}</p>
                <StatusBadge
                  tone={sel.status === 'done' ? 'success' : sel.status === 'current' ? 'warning' : 'future'}
                >
                  {statusLabel(sel)}
                </StatusBadge>
              </div>
              <div className="frame frame-sm frame-gold overflow-hidden p-0">
                {(() => {
                  // Recorte de 120×48 px do mapa, centrado no marco da etapa (sem cortar fora da arte).
                  const [sx, sy] = anchors.journey.stops[sel.key] as [number, number];
                  const px = Math.min(100, Math.max(0, ((sx - 60) / (MAP_W - 120)) * 100));
                  const py = Math.min(100, Math.max(0, ((sy - 34) / (MAP_H - 48)) * 100));
                  return (
                    <div
                      className="pixelated w-full"
                      aria-hidden="true"
                      style={{
                        aspectRatio: '120 / 48',
                        backgroundImage: `url(${mapUrl})`,
                        backgroundSize: `${(MAP_W / 120) * 100}% auto`,
                        backgroundPosition: `${px}% ${py}%`,
                        imageRendering: 'pixelated',
                      }}
                    />
                  );
                })()}
              </div>
              <p className="text-sm text-parchment">{sel.description}</p>
              {sel.release ? (
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <PixelIcon name="lock" size={14} /> Parte desta etapa chega na {sel.release}.
                </p>
              ) : null}
              <div>
                <p className="mb-1 font-display font-bold text-gold">
                  Missões da Etapa ({sel.missions.filter((m) => m.done).length}/{sel.missions.length})
                </p>
                <ul className="flex flex-col gap-1">
                  {sel.missions.map((m) => {
                    const inner = (
                      <>
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center border-2 border-outline',
                            m.done ? 'bg-emerald' : 'bg-parchment',
                          )}
                          aria-hidden="true"
                        >
                          {m.done ? (
                            <PixelIcon name="check" size={12} />
                          ) : !m.available ? (
                            <PixelIcon name="lock" size={10} />
                          ) : null}
                        </span>
                        <span className={cn('flex-1 text-sm', m.done && 'line-through opacity-70')}>
                          {m.title}
                        </span>
                        <span className="sr-only">
                          {m.done ? 'concluída' : m.available ? 'disponível' : 'indisponível'}
                        </span>
                      </>
                    );
                    return (
                      <li key={m.title}>
                        {m.href && m.available && !m.done ? (
                          <Link
                            to={m.href}
                            className="flex items-center gap-2 border-2 border-gold-dark bg-[#2b3253] px-2 py-1 hover:bg-surface-3"
                          >
                            {inner}
                            <PixelIcon name="arrowright" size={14} />
                          </Link>
                        ) : (
                          <div className="flex items-center gap-2 border-2 border-surface-3 bg-surface px-2 py-1">
                            {inner}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div>
                <p className="mb-1 font-display font-bold text-gold">Recompensas da Etapa</p>
                <p className="flex items-center gap-2 border-2 border-dashed border-surface-3 p-2 text-xs text-muted">
                  <PixelIcon name="chest" size={24} /> XP, moedas e cristais vêm das atividades reais desta
                  etapa: aulas, avaliações, revisões e missões diárias.
                </p>
              </div>
            </PixelPanel>
          ) : null}

          <div className="grid gap-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]">
            <ParchmentCard title="Progresso Geral da Jornada" icon="shield" ribbon="emerald">
              <p className="flex items-center justify-between font-display font-bold">
                Etapas concluídas: {data.progress.done} de {data.progress.total} <span>{pct}%</span>
              </p>
              <div
                className="pixel-bar mt-1"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={data.progress.total}
                aria-valuenow={data.progress.done}
                aria-label="Etapas concluídas"
              >
                <span className="bg-emerald" style={{ width: `${pct}%` }} />
              </div>
            </ParchmentCard>
            <PixelPanel title="Marcos da Preparação" icon="trophy">
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                {data.stops.slice(0, 7).map((s) => (
                  <li key={s.key} className="flex flex-col items-center gap-1 text-center">
                    <span
                      className={cn(
                        'relative flex h-11 w-11 items-center justify-center border-2 border-outline',
                        s.status === 'done' ? 'bg-[#1f4b33]' : 'bg-surface-2',
                      )}
                    >
                      <PixelIcon
                        name={s.status === 'locked' ? 'lock' : ICONS[s.key]}
                        size={26}
                        className={s.status === 'locked' ? 'opacity-60' : undefined}
                      />
                      {s.status === 'done' ? (
                        <span className="absolute -right-1.5 -bottom-1.5 flex h-5 w-5 items-center justify-center border-2 border-outline bg-emerald">
                          <PixelIcon name="check" size={12} />
                        </span>
                      ) : null}
                    </span>
                    <span className="text-[0.68rem] leading-tight text-parchment">{s.title}</span>
                  </li>
                ))}
              </ul>
            </PixelPanel>
          </div>
        </div>
      )}
      {data && !data.contest ? (
        <div className="mt-4">
          <PixelLinkButton to="/app/concursos/novo" icon="flag">
            Cadastrar seu concurso
          </PixelLinkButton>
        </div>
      ) : null}
    </>
  );
}
