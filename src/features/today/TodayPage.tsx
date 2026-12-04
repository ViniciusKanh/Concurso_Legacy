/**
 * T20 — Meu Dia (protótipo): navegação entre dias, Resumo do Dia (anel de progresso), Foco de Hoje,
 * Próximos Compromissos, Agenda de Estudos com horários (a partir do horário de início salvo no perfil),
 * Missões do Dia e Dica do Oráculo. O realizado vem de eventos reais (etapas, questões, revisões).
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ProfileDto, TodayDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { akeys, useToday } from '@/lib/academia';
import { keys, useProfile } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { BoardTitle, Panel, fmtMin, fmtPct } from '@/components/ui/Board';
import { MissionList } from '@/features/gamification/MissionList';
import { subjectIcon } from '@/features/academia/kit';
import { BREAK, hhmm, schedule, type Block } from './schedule';

const KIND: Record<string, { icon: IconName; label: string }> = {
  Teoria: { icon: 'openbook', label: 'Aula' },
  Exercícios: { icon: 'swords', label: 'Exercícios' },
  Revisão: { icon: 'cycle', label: 'Revisão' },
};
function minutesNow() {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
}
const addDays = (civil: string, n: number) => {
  const d = new Date(`${civil}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const fullDate = (civil: string) => {
  const s = new Date(`${civil}T12:00:00Z`).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return s.charAt(0).toUpperCase() + s.slice(1).replace('.', '');
};

function Ring({ value, label }: { value: number; label: string }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative h-[120px] w-[120px] shrink-0">
      <svg
        viewBox="0 0 100 100"
        width="120"
        height="120"
        role="img"
        aria-label={`${label}: ${Math.round(v * 100)}%`}
      >
        <circle cx="50" cy="50" r={r} fill="none" stroke="#1b1530" strokeWidth="16" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="#2e3552" strokeWidth="11" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="#65B987"
          strokeWidth="11"
          strokeDasharray={`${v * c} ${c}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl leading-none font-bold">{Math.round(v * 100)}%</span>
        <span className="text-[11px] text-muted">{label}</span>
      </div>
    </div>
  );
}

function blockAction(b: Block) {
  if (b.kind === 'Revisão') return { to: '/app/revisoes', icon: 'cycle' as const, label: 'Revisar' };
  if (b.kind === 'Exercícios') return { to: '/app/questoes', icon: 'swords' as const, label: 'Treinar' };
  if (b.lesson)
    return { to: `/app/academia/aula/${b.lesson.id}/plano`, icon: 'play' as const, label: 'Estudar' };
  return {
    to: `/app/academia/${b.subjectId}`,
    icon: 'anvil' as const,
    label: b.courseReady ? 'Abrir curso' : 'Estruturar',
  };
}

function StartTime({ d }: { d: TodayDto }) {
  const prof = useProfile();
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState(d.studyStart);
  const save = useMutation({
    mutationFn: (studyStart: string) =>
      api<ProfileDto>('/api/profile/preferences', {
        method: 'PUT',
        body: { ...(prof.data?.preferences ?? {}), studyStart },
      }),
    onSuccess: (p) => {
      qc.setQueryData(keys.profile, p);
      void qc.invalidateQueries({ queryKey: akeys.today });
      toast.push('success', 'Horário de início salvo.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  return (
    <form
      className="flex items-center gap-1.5 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(v);
      }}
    >
      <label htmlFor="inicio" className="font-semibold">
        Início
      </label>
      <input
        id="inicio"
        type="time"
        step={900}
        value={v}
        onChange={(e) => setV(e.target.value)}
        className="pixel-input w-28 py-0.5"
      />
      {v !== d.studyStart ? (
        <PixelButton type="submit" size="sm" variant="gold" loading={save.isPending}>
          Salvar
        </PixelButton>
      ) : null}
    </form>
  );
}

export function TodayPage() {
  useDocumentTitle('Meu Dia');
  const [sp, setSp] = useSearchParams();
  const date = sp.get('data') ?? undefined;
  const q = useToday(date);
  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const go = (n: number) => {
    const nd = addDays(d.date, n);
    setSp(nd === d.today ? {} : { data: nd });
  };
  const blocks = schedule(d);
  const planned = blocks.reduce((s, b) => s + b.minutes, 0);
  const realized = d.done?.minutes ?? 0;
  const goal = planned || d.minutesToday;
  const progress = goal ? realized / goal : 0;
  const sessionsDone = blocks.filter((b) => b.done).length;
  const nowMin = minutesNow();
  const current = d.isToday ? (blocks.find((b) => !b.done && nowMin < b.end) ?? null) : null;
  const focus = blocks.find((b) => b.kind === 'Teoria' && !b.done) ?? blocks.find((b) => !b.done) ?? null;
  const daily = d.missions.daily;

  return (
    <>
      <BoardTitle
        icon="calendar"
        title="Meu Dia"
        subtitle="Seu planejamento de hoje, focado e equilibrado."
        right={
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Dia anterior"
              onClick={() => go(-1)}
              className="flex h-9 w-9 items-center justify-center border-2 border-gold-dark bg-night-deep hover:border-gold"
            >
              <PixelIcon name="arrowleft" size={18} />
            </button>
            <span
              className="flex items-center gap-2 border-2 border-gold-dark bg-night-deep px-3 py-1 font-display text-sm font-bold"
              aria-live="polite"
            >
              <PixelIcon name="calendar" size={20} />
              {fullDate(d.date)}
            </span>
            <button
              type="button"
              aria-label="Próximo dia"
              onClick={() => go(1)}
              className="flex h-9 w-9 items-center justify-center border-2 border-gold-dark bg-night-deep hover:border-gold"
            >
              <PixelIcon name="arrowright" size={18} />
            </button>
            {!d.isToday ? (
              <PixelButton size="sm" variant="gold" onClick={() => setSp({})}>
                Hoje
              </PixelButton>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)_minmax(0,0.85fr)]">
        <div className="flex flex-col gap-3">
          <Panel icon="target" title="Resumo do Dia">
            <div className="flex items-center gap-4">
              <Ring value={progress} label={d.done ? 'do dia' : 'futuro'} />
              <ul className="flex-1 space-y-1.5 text-sm">
                <li className="flex items-center gap-2">
                  <PixelIcon name="target" size={18} /> Meta:{' '}
                  <strong className="ml-auto">{fmtMin(goal)}</strong>
                </li>
                <li className="flex items-center gap-2">
                  <PixelIcon name="check" size={18} /> Realizado:{' '}
                  <strong className="ml-auto">{d.done ? fmtMin(realized) : '—'}</strong>
                </li>
                <li className="flex items-center gap-2">
                  <PixelIcon name="hourglass" size={18} /> Restante:{' '}
                  <strong className="ml-auto">{fmtMin(Math.max(0, goal - realized))}</strong>
                </li>
                <li className="flex items-center gap-2">
                  <PixelIcon name="calendar" size={18} /> Sessões:{' '}
                  <strong className="ml-auto">
                    {sessionsDone} / {blocks.length}
                  </strong>
                </li>
              </ul>
            </div>
            {d.done ? (
              <div className="mt-3 grid grid-cols-4 gap-1 text-center text-xs">
                {[
                  ['openbook', 'Etapas', d.done.lessonSteps],
                  ['swords', 'Questões', d.done.questions],
                  ['cycle', 'Revisões', d.done.reviews],
                  ['hourglass', 'Tempo', fmtMin(d.done.minutes)],
                ].map(([i, l, v]) => (
                  <div key={l as string} className="border-2 border-gold-dark/70 bg-night-deep p-1">
                    <PixelIcon name={i as IconName} size={22} className="mx-auto" />
                    <p className="font-display text-base font-bold">{v}</p>
                    <p className="text-muted">{l}</p>
                  </div>
                ))}
              </div>
            ) : null}
            <p className="mt-2 text-[11px] text-muted">
              Tempo estimado pelas etapas de aula, avaliações e revisões registradas ({fmtPct(progress, 0)} da
              meta).
            </p>
          </Panel>

          <Panel icon="target" title="Foco de Hoje" tone="parchment">
            {focus ? (
              <div className="flex items-center gap-3">
                <PixelIcon name={subjectIcon(focus.subjectName)} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg leading-tight font-bold">{focus.subjectName}</p>
                  <p className="text-sm text-ink-soft">{focus.lesson?.title ?? KIND[focus.kind]!.label}</p>
                  <p className="mt-1 flex flex-wrap gap-2 text-xs font-bold">
                    {blocks
                      .filter((b) => b.subjectId === focus.subjectId)
                      .map((b, i) => (
                        <span key={i} className="flex items-center gap-1">
                          <PixelIcon name={KIND[b.kind]!.icon} size={14} />
                          {KIND[b.kind]!.label}
                        </span>
                      ))}
                  </p>
                </div>
                <PixelIcon name="openbook" size={44} />
              </div>
            ) : (
              <p className="text-sm text-ink-soft">
                {blocks.length ? 'Tudo concluído por hoje! ✓' : 'Sem blocos de estudo neste dia.'}
              </p>
            )}
          </Panel>

          <Panel icon="calendar" title="Próximos Compromissos">
            <ul className="flex flex-col gap-1.5 text-sm">
              {d.dueFlashcards > 0 ? (
                <li>
                  <Link to="/app/revisoes" className="flex items-center gap-2 hover:underline">
                    <PixelIcon name="cycle" size={20} />
                    <span className="flex-1">Revisão de flashcards</span>
                    <strong>{d.dueFlashcards} devidos</strong>
                  </Link>
                </li>
              ) : null}
              {d.monsters > 0 ? (
                <li>
                  <Link to="/app/erros" className="flex items-center gap-2 hover:underline">
                    <PixelIcon name="slime" size={20} />
                    <span className="flex-1">Bestiário de erros</span>
                    <strong>{d.monsters}</strong>
                  </Link>
                </li>
              ) : null}
              {d.openAttempts.map((a) => (
                <li key={a.id}>
                  <Link to={`/app/questoes/${a.id}`} className="flex items-center gap-2 hover:underline">
                    <PixelIcon name="hourglass" size={20} />
                    <span className="flex-1 truncate">Continuar: {a.title}</span>
                  </Link>
                </li>
              ))}
              {d.next ? (
                <li className="flex items-center gap-2">
                  <PixelIcon name="calendar" size={20} />
                  <button
                    type="button"
                    className="flex-1 text-left hover:underline"
                    onClick={() =>
                      go(Math.round((Date.parse(d.next!.date) - Date.parse(d.date)) / 86400_000))
                    }
                  >
                    {d.next.date === addDays(d.date, 1) ? 'Amanhã' : fullDate(d.next.date).split(',')[0]}:{' '}
                    {d.next.agenda
                      .map((a) => a.subjectName)
                      .slice(0, 2)
                      .join(', ')}
                    {d.next.agenda.length > 2 ? '…' : ''}
                  </button>
                  <strong>{fmtMin(d.next.agenda.reduce((s, a) => s + a.minutes, 0))}</strong>
                </li>
              ) : null}
              {d.contest?.daysUntilExam != null && d.contest.daysUntilExam >= 0 ? (
                <li className="flex items-center gap-2">
                  <PixelIcon name="flag" size={20} />
                  <span className="flex-1">Prova — {d.contest.agency}</span>
                  <strong>em {d.contest.daysUntilExam} dias</strong>
                </li>
              ) : null}
            </ul>
          </Panel>
        </div>

        <Panel
          icon="calendar"
          title="Agenda de Estudos"
          extra={
            <>
              {planned ? (
                <span className="font-display text-sm font-bold">
                  {fmtMin(realized)} de {fmtMin(planned)} ({fmtPct(progress, 0)})
                </span>
              ) : null}
              <StartTime key={d.studyStart} d={d} />
            </>
          }
        >
          {!d.contest ? (
            <EmptyState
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
              icon="sun"
              title="Dia de descanso"
              description="Descansar não tira XP nem quebra seu progresso. Se quiser, faça uma revisão leve."
              action={
                <PixelLinkButton to="/app/heroi" variant="secondary" icon="gear">
                  Ajustar disponibilidade
                </PixelLinkButton>
              }
            />
          ) : !blocks.length ? (
            <EmptyState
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
            <ol className="relative flex flex-col gap-3 pl-9">
              <span aria-hidden="true" className="absolute top-3 bottom-3 left-[13px] w-1 bg-gold-dark/70" />
              {blocks.map((b, i) => {
                const k = KIND[b.kind]!;
                const isNow = current === b;
                const act = blockAction(b);
                return (
                  <li key={i} className="relative flex items-stretch gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute top-1/2 -left-9 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border-2 border-outline',
                        b.done ? 'bg-emerald' : isNow ? 'bg-blue' : 'bg-surface-3',
                      )}
                    >
                      {b.done ? (
                        <PixelIcon name="check" size={16} />
                      ) : isNow ? (
                        <PixelIcon name="play" size={14} />
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        'flex w-28 shrink-0 items-center justify-center border-2 border-outline font-display text-sm font-bold',
                        isNow ? 'bg-blue-dark' : 'bg-night-deep',
                      )}
                    >
                      {hhmm(b.start)} – {hhmm(b.end)}
                    </span>
                    <div
                      className={cn(
                        'flex min-w-0 flex-1 items-center gap-2 border-2 border-outline p-2',
                        b.done
                          ? 'bg-[#cfe9d3] text-ink'
                          : isNow
                            ? 'bg-[#dbe8f7] text-ink shadow-[0_0_0_2px_var(--color-blue)]'
                            : 'bg-paper-soft text-ink',
                      )}
                    >
                      <PixelIcon name={k.icon} size={28} />
                      <div className="min-w-0 flex-1">
                        <p className="font-display font-bold">
                          {k.label}: {b.subjectName}
                        </p>
                        <p className="truncate text-xs text-ink-soft">
                          {b.lesson
                            ? b.lesson.title
                            : b.kind === 'Exercícios'
                              ? '10 questões ou mais'
                              : b.kind === 'Revisão'
                                ? 'Flashcards e erros'
                                : 'Próxima aula da disciplina'}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-bold">{b.minutes} min</span>
                      {!b.done ? (
                        <PixelLinkButton
                          to={act.to}
                          size="sm"
                          variant={isNow ? 'secondary' : 'ghost'}
                          icon={act.icon}
                          aria-label={`${act.label}: ${b.subjectName}`}
                        >
                          {isNow ? act.label : ''}
                        </PixelLinkButton>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="mt-3 text-xs text-muted">
            Distribuição pela sua disponibilidade e pelo peso das disciplinas no edital, com {BREAK} min de
            pausa entre blocos. Um bloco fica concluído quando o realizado do dia cobre a atividade (aula
            concluída, 10 questões ou 10 revisões).
          </p>
        </Panel>

        <div className="flex flex-col gap-3">
          <Panel
            icon="flag"
            title={`Missões do Dia (${daily.filter((m) => m.done).length}/${daily.length})`}
            tone="parchment"
          >
            <MissionList missions={daily} compact />
            <Link to="/app/missoes" className="mt-2 block text-right text-sm font-bold underline">
              Ver todas as missões
            </Link>
          </Panel>
          <section className="frame frame-violet text-parchment">
            <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
              <PixelIcon name="wizard" size={24} /> Dica do Oráculo
            </h2>
            <div className="flex items-center gap-3">
              <OracleSprite scale={3} className="shrink-0" />
              <p className="text-sm">
                {d.streak > 0 ? `Você está há ${d.streak} dia(s) em sequência. ` : ''}
                Mantenha blocos de 50 minutos com foco total e 10 minutos de pausa. Consistência hoje aumenta
                muito a retenção.
              </p>
            </div>
          </section>
          <section className="frame frame-gold-night flex items-center gap-3 text-parchment">
            <PixelIcon name="flame" size={40} />
            <div>
              <p className="font-display text-xl font-bold text-gold">{d.streak} dia(s) de sequência</p>
              <p className="text-sm">
                {d.studiedToday ? 'Você já estudou hoje!' : 'Estude hoje para manter a chama.'}
              </p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
