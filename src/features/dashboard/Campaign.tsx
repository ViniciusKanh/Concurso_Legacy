import { Link } from 'react-router';
import type { DashboardDto } from '@shared/api';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import sceneUrl from '@/assets/scenes/login-scene.png';
import { pct, subjectIcon } from '@/features/academia/kit';

type C = DashboardDto['campaign'];
const STEP_NAMES = [
  'Introdução',
  'Objetivos',
  'Fundamentos',
  'Exemplos',
  'Videoaulas',
  'Exercícios',
  'Resumo',
  'Avaliação',
];
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

/** "Continue sua Campanha": a próxima aula real (em andamento ou a seguinte), com as 8 etapas. */
export function CampaignCard({ c, hero }: { c: C; hero: DashboardDto['hero'] }) {
  const k = c.continue;
  const subj = k ? c.subjects.find((s) => s.id === k.subjectId) : null;
  const walk = Math.min(0.82, Math.max(0.08, subj?.progress ?? 0.08));
  return (
    <section
      aria-labelledby="campanha"
      className="frame frame-gold-night grid gap-0 overflow-hidden p-0 text-parchment md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:col-span-7"
    >
      <div
        className="pixelated relative min-h-[210px] bg-cover"
        style={{ backgroundImage: `url(${sceneUrl})`, backgroundPosition: '50% 70%' }}
        aria-hidden="true"
      >
        <span className="absolute top-2 left-2 border-2 border-outline bg-night/85 px-2 py-0.5 font-display text-xs font-bold text-gold">
          {subj ? `${subj.lessonsDone}/${subj.lessons} aulas` : 'Rumo ao castelo'}
        </span>
        <div className="absolute bottom-[14%] -translate-x-1/2" style={{ left: `${walk * 100}%` }}>
          <HeroSprite avatar={hero.avatar} scale={3} />
        </div>
      </div>
      <div className="flex flex-col gap-2 p-4">
        <h2
          id="campanha"
          className="flex items-center gap-2 font-display text-xl font-bold text-gold text-shadow-pixel"
        >
          <PixelIcon name="flag" size={26} /> Continue sua Campanha
        </h2>
        {k ? (
          <>
            <p className="flex items-center gap-2 text-sm text-muted">
              <PixelIcon name={subjectIcon(k.subjectName)} size={20} /> {k.subjectName} · Módulo{' '}
              {k.moduleIndex + 1}
            </p>
            <p className="font-display text-2xl leading-tight font-bold">
              Aula {String(k.lessonIndex + 1).padStart(2, '0')} — {k.title}
            </p>
            <p className="truncate text-sm text-muted">{k.moduleTitle}</p>
            <ol
              className="mt-1 grid grid-cols-8 gap-1"
              aria-label={`${k.stepsDone} de ${k.totalSteps} etapas concluídas`}
            >
              {STEP_NAMES.map((n, i) => (
                <li
                  key={n}
                  title={n}
                  className={cn(
                    'h-3 border-2 border-outline',
                    i < k.stepsDone
                      ? 'bg-emerald'
                      : i === k.stepsDone
                        ? 'bg-gold anim-flicker'
                        : 'bg-surface-3',
                  )}
                />
              ))}
            </ol>
            <p className="text-xs text-muted">
              {k.started
                ? `${k.stepsDone} de ${k.totalSteps} etapas · próxima: ${STEP_NAMES[Math.min(k.stepsDone, 7)]}`
                : 'Aula ainda não iniciada'}
              {k.status !== 'ready' ? ' · o Professor escreve a aula ao iniciar' : ''}
            </p>
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              <PixelLinkButton
                to={
                  k.status === 'ready'
                    ? `/app/academia/aula/${k.lessonId}`
                    : `/app/academia/aula/${k.lessonId}/plano`
                }
                size="lg"
                icon="play"
              >
                {k.started ? 'Continuar Aula' : 'Iniciar Aula'}
              </PixelLinkButton>
              <PixelLinkButton to={`/app/academia/${k.subjectId}`} variant="secondary" icon="castle">
                Módulos
              </PixelLinkButton>
            </div>
          </>
        ) : c.subjects.length ? (
          <EmptyState
            icon="anvil"
            title="Forje seus cursos"
            description="O programa do edital já está aprovado. Estruture os cursos e a sua campanha começa aqui."
            action={
              <PixelLinkButton to="/app/academia/forja" variant="ai" icon="anvil">
                Abrir a Forja
              </PixelLinkButton>
            }
          />
        ) : (
          <EmptyState
            icon="scroll"
            title="A campanha começa pelo edital"
            description="Importe e aprove o edital no Arquivo Real para gerar seus cursos."
            action={
              <PixelLinkButton to="/app/editais" icon="scroll">
                Arquivo Real
              </PixelLinkButton>
            }
          />
        )}
      </div>
    </section>
  );
}

/** Mapa das Disciplinas: cada disciplina é uma trilha de módulos (castelos) preenchida pelas aulas concluídas. */
export function SubjectsMapCard({ c }: { c: C }) {
  return (
    <ParchmentCard
      title="Mapa das Disciplinas"
      icon="map"
      ribbon="blue"
      className="lg:col-span-12"
      action={
        <Link to="/app/academia" className="font-display text-sm font-bold underline">
          Academia ›
        </Link>
      }
    >
      {c.subjects.length === 0 ? (
        <p className="text-sm text-ink-soft">As trilhas aparecem quando o edital for aprovado.</p>
      ) : (
        <ul className="grid gap-x-6 gap-y-2 lg:grid-cols-2">
          {c.subjects.map((s) => (
            <li key={s.id} className="flex items-center gap-2 border-b-2 border-parchment-3 pb-2">
              <PixelIcon name={subjectIcon(s.name)} size={28} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <Link
                    to={`/app/academia/${s.id}`}
                    className="truncate font-display font-bold hover:underline"
                  >
                    {s.name}
                  </Link>
                  <span className="shrink-0 text-xs font-semibold">
                    {s.structured
                      ? `${s.lessonsDone}/${s.lessons} aulas · ${s.accuracy === null ? 'sem questões' : `${pct(s.accuracy)} acerto`}`
                      : 'a estruturar'}
                  </span>
                </div>
                {s.structured ? (
                  <ol className="mt-1 flex items-center" aria-label={`Módulos de ${s.name}`}>
                    {s.modules.map((m, i) => {
                      const f = m.total ? m.done / m.total : 0;
                      return (
                        <li key={m.title} className="flex flex-1 items-center last:flex-none">
                          <span
                            title={`${m.title}: ${m.done}/${m.total} aulas`}
                            className={cn(
                              'relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden border-2 border-outline',
                              f === 1 ? 'bg-gold shadow-[0_0_0_2px_var(--color-gold-dark)]' : 'bg-[#e5dcc6]',
                            )}
                          >
                            {f > 0 && f < 1 ? (
                              <span
                                className="absolute inset-x-0 bottom-0 bg-emerald"
                                style={{ height: `${f * 100}%` }}
                              />
                            ) : null}
                            <PixelIcon name={f === 1 ? 'check' : 'castle'} size={16} className="relative" />
                          </span>
                          {i < s.modules.length - 1 ? (
                            <span
                              className={cn(
                                'mx-0.5 h-1 flex-1 border-y border-outline/40',
                                f === 1 ? 'bg-gold' : 'bg-parchment-3',
                              )}
                              aria-hidden="true"
                            />
                          ) : null}
                        </li>
                      );
                    })}
                    <li className="ml-1 shrink-0" aria-hidden="true">
                      <PixelIcon
                        name="trophy"
                        size={20}
                        className={s.progress === 1 ? '' : 'opacity-40 grayscale'}
                      />
                    </li>
                  </ol>
                ) : (
                  <Link
                    to={`/app/academia/${s.id}`}
                    className="text-xs font-semibold text-violet-dark underline"
                  >
                    Estruturar curso com o Pedagogo
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-ink-soft">
        Castelo dourado = módulo concluído; verde = aulas concluídas dentro do módulo.
      </p>
    </ParchmentCard>
  );
}

/** Ritmo do Herói: sequência, XP real por dia e pendências (revisões e Bestiário). */
export function RhythmCard({ c }: { c: C }) {
  const max = Math.max(50, ...c.xpByDay.map((d) => d.xp));
  const week = c.xpByDay.reduce((a, d) => a + d.xp, 0);
  return (
    <PixelPanel title="Ritmo do Herói" icon="flame" className="lg:col-span-4">
      <div className="flex items-center gap-3">
        <div className="flex flex-col items-center border-2 border-gold-dark bg-surface px-3 py-2">
          <PixelIcon name="flame" size={36} className={c.streak ? 'anim-flicker' : 'opacity-50 grayscale'} />
          <span className="font-display text-2xl leading-none font-bold text-gold">{c.streak}</span>
          <span className="text-[0.7rem]">dia(s) seguidos</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex justify-between font-display text-sm font-bold">
            XP nos últimos 7 dias <span className="text-gold">{week}</span>
          </p>
          <ul className="mt-1 flex h-20 items-end gap-1" aria-label="XP por dia">
            {c.xpByDay.map((d) => {
              const [y, m, dd] = d.date.split('-').map(Number) as [number, number, number];
              return (
                <li
                  key={d.date}
                  className="flex flex-1 flex-col items-center gap-0.5"
                  title={`${d.date.split('-').reverse().join('/')}: ${d.xp} XP`}
                >
                  <span
                    className={cn('w-full border-2 border-outline', d.xp ? 'bg-gold' : 'bg-surface-3')}
                    style={{ height: `${Math.max(4, (d.xp / max) * 60)}px` }}
                  />
                  <span className="text-[0.65rem]">{WEEK[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link
          to="/app/revisoes"
          className={cn(
            'flex items-center gap-2 border-2 px-2 py-1.5 text-sm font-semibold',
            c.flashcardsDue ? 'border-violet bg-violet-dark' : 'border-surface-3 bg-surface-2',
          )}
        >
          <PixelIcon name="cycle" size={22} /> {c.flashcardsDue} revisões
        </Link>
        <Link
          to="/app/erros"
          className={cn(
            'flex items-center gap-2 border-2 px-2 py-1.5 text-sm font-semibold',
            c.monsters ? 'border-emerald bg-emerald-dark' : 'border-surface-3 bg-surface-2',
          )}
        >
          <PixelIcon name="slime" size={22} /> {c.monsters} monstros
        </Link>
      </div>
      <p className="mt-2 text-xs text-muted">
        Descanso não quebra seu progresso: a sequência só celebra os dias estudados.
      </p>
    </PixelPanel>
  );
}
