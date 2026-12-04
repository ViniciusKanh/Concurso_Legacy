import { Link } from 'react-router';
import { errorMessage } from '@/lib/api';
import { useToday } from '@/lib/academia';
import { useDashboard } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { MissionList } from '@/features/gamification/MissionList';
import { civil, fmtMin, subjectIcon } from '@/features/academia/kit';

const KIND: Record<string, { icon: IconName; cls: string; label: string }> = {
  Teoria: { icon: 'openbook', cls: 'border-blue-dark bg-[#dbe8f7]', label: 'Teoria' },
  Exercícios: { icon: 'swords', cls: 'border-ruby-dark bg-[#f8dcdc]', label: 'Exercícios' },
  Revisão: { icon: 'cycle', cls: 'border-violet-dark bg-[#e9e0fb]', label: 'Revisão' },
};
const WEEK = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

/** T20 — Meu Dia: agenda do dia (disponibilidade + programa + progresso), missões e pendências reais. */
export function TodayPage() {
  useDocumentTitle('Meu Dia');
  const q = useToday();
  const dash = useDashboard();
  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const total = d.agenda.reduce((a, b) => a + b.minutes, 0);

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-gold-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="sun" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Meu Dia</h1>
          <p className="text-muted">
            {WEEK[d.weekday]}, {civil(d.date)} ·{' '}
            {d.minutesToday ? `${fmtMin(d.minutesToday)} disponíveis hoje` : 'dia de descanso'}
          </p>
        </div>
        {d.contest?.daysUntilExam != null && d.contest.daysUntilExam >= 0 ? (
          <p className="frame frame-sm frame-parchment ml-auto font-display font-bold">
            <PixelIcon name="calendar" size={20} className="mr-1 inline" /> Prova em {d.contest.daysUntilExam}{' '}
            dias
          </p>
        ) : null}
      </header>

      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_260px]">
        <section className="frame frame-parchment">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <PixelIcon name="calendar" size={26} /> Agenda de Hoje
            </h2>
            {total ? <span className="font-display font-bold">{fmtMin(total)}</span> : null}
          </div>
          {!d.contest ? (
            <EmptyState
              tone="parchment"
              icon="atlas"
              title="Defina seu concurso"
              action={
                <PixelLinkButton to="/app/concursos/novo" icon="flag">
                  Cadastrar
                </PixelLinkButton>
              }
            />
          ) : d.minutesToday === 0 ? (
            <EmptyState
              tone="parchment"
              icon="sun"
              title="Hoje é dia de descanso"
              description="Descansar não tira XP nem quebra seu progresso. Se quiser, faça uma revisão leve."
              action={
                <PixelLinkButton to="/app/configuracoes" variant="secondary" icon="gear">
                  Ajustar disponibilidade
                </PixelLinkButton>
              }
            />
          ) : d.agenda.length === 0 ? (
            <EmptyState
              tone="parchment"
              icon="scroll"
              title="Sem programa aprovado"
              description="Aprove o edital para montar a agenda."
              action={
                <PixelLinkButton to="/app/editais" icon="scroll">
                  Arquivo Real
                </PixelLinkButton>
              }
            />
          ) : (
            <ol className="flex flex-col gap-2">
              {d.agenda.map((b, i) => {
                const k = KIND[b.kind]!;
                return (
                  <li
                    key={i}
                    className={cn(
                      'flex flex-wrap items-center gap-2 border-l-[6px] border-y-2 border-r-2 p-2',
                      k.cls,
                    )}
                  >
                    <PixelIcon name={k.icon} size={28} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1 font-display font-bold">
                        <PixelIcon name={subjectIcon(b.subjectName)} size={18} /> {b.subjectName}
                      </p>
                      <p className="text-xs">
                        {k.label} · {b.minutes} min{b.lesson ? ` · ${b.lesson.title}` : ''}
                      </p>
                    </div>
                    {b.kind === 'Revisão' ? (
                      <PixelLinkButton to="/app/revisoes" size="sm" variant="secondary" icon="cycle">
                        Revisar
                      </PixelLinkButton>
                    ) : b.kind === 'Exercícios' ? (
                      <PixelLinkButton to="/app/questoes" size="sm" variant="secondary" icon="swords">
                        Treinar
                      </PixelLinkButton>
                    ) : b.lesson ? (
                      <PixelLinkButton to={`/app/academia/aula/${b.lesson.id}/plano`} size="sm" icon="play">
                        Estudar
                      </PixelLinkButton>
                    ) : (
                      <PixelLinkButton
                        to={`/app/academia/${b.subjectId}`}
                        size="sm"
                        variant="ai"
                        icon="anvil"
                      >
                        {b.courseReady ? 'Abrir curso' : 'Estruturar curso'}
                      </PixelLinkButton>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-2 text-xs text-ink-soft">
            Distribuição determinística pela sua disponibilidade e pelo peso das disciplinas no edital.
          </p>
        </section>

        <section className="frame frame-parchment">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <PixelIcon name="target" size={26} /> Missões de Hoje
            </h2>
            <span className="text-sm font-bold">
              {d.missions.daily.filter((m) => m.done).length} de {d.missions.daily.length} concluídas
            </span>
          </div>
          <MissionList missions={d.missions.daily} compact />
          <Link to="/app/missoes" className="mt-2 block text-right text-sm underline">
            Ver todas as missões
          </Link>
        </section>

        <aside className="grid gap-3 sm:grid-cols-2 lg:col-span-2 2xl:col-span-1 2xl:flex 2xl:flex-col">
          <section className="frame frame-gold-night flex flex-col items-center gap-1 text-center text-parchment sm:row-span-3 2xl:row-span-1">
            <HeroSprite avatar={dash.data?.hero.avatar} scale={3} />
            <p className="flex items-center gap-1 font-display text-2xl font-bold text-gold">
              <PixelIcon name="flame" size={28} /> {d.streak} dia(s)
            </p>
            <p className="text-sm">{d.studiedToday ? 'Você já estudou hoje!' : 'Sequência de estudos'}</p>
          </section>
          {(
            [
              ['cycle', `${d.dueFlashcards} flashcard(s) devidos`, '/app/revisoes', d.dueFlashcards > 0],
              ['slime', `${d.monsters} monstro(s) no Bestiário`, '/app/erros', d.monsters > 0],
            ] as const
          ).map(([icon, t, to, hot]) => (
            <Link
              key={to}
              to={to}
              className={cn(
                'frame frame-sm flex items-center gap-2 font-semibold',
                hot ? 'frame-violet text-parchment' : 'frame-parchment',
              )}
            >
              <PixelIcon name={icon} size={26} /> {t}
            </Link>
          ))}
          {d.openAttempts.map((a) => (
            <Link
              key={a.id}
              to={`/app/questoes/${a.id}`}
              className="frame frame-sm frame-parchment flex items-center gap-2 text-sm font-semibold"
            >
              <PixelIcon name="hourglass" size={22} /> Continuar: {a.title}
            </Link>
          ))}
        </aside>
      </div>
    </>
  );
}
