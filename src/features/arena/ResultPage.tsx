import { ReportButton } from '@/features/system/ReportButton';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { AttemptDto, ResultDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useAction, useResult } from '@/lib/academia';
import { useDashboard } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Tabs } from '@/components/ui/Navigation';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { HeroSprite, OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { fmtDuration, Meter, pct, RewardChips } from '@/features/academia/kit';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const DIFF = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' } as const;

function verdict(p: number) {
  if (p >= 0.9) return { text: 'EXCELENTE!', tone: 'bg-emerald-dark' };
  if (p >= 0.7) return { text: 'BOM DESEMPENHO!', tone: 'bg-emerald-dark' };
  if (p >= 0.5) return { text: 'NO CAMINHO CERTO', tone: 'bg-gold-dark' };
  return { text: 'HORA DE REVISAR', tone: 'bg-ruby-dark' };
}
function mastery(avg: number | null) {
  if (avg === null) return '—';
  if (avg >= 0.85) return 'Avançado';
  if (avg >= 0.6) return 'Intermediário';
  return 'Iniciante';
}

function QuestionItem({
  q,
  n,
  open,
  onToggle,
}: {
  q: ResultDto['questions'][number];
  n: number;
  open: boolean;
  onToggle: () => void;
}) {
  const ok = q.correct === true;
  const blank = q.correct === null;
  return (
    <li
      className={cn(
        'border-[3px]',
        ok ? 'border-emerald-dark' : blank ? 'border-surface-3' : 'border-ruby-dark',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 bg-[#f7ecd2] text-left"
      >
        <span
          className={cn(
            'flex w-20 shrink-0 items-center justify-center gap-1 self-stretch py-1.5 font-display text-lg font-bold text-parchment',
            ok ? 'bg-emerald-dark' : blank ? 'bg-surface-3' : 'bg-ruby-dark',
          )}
        >
          <PixelIcon name={ok ? 'check' : 'close'} size={18} /> Q{n}
        </span>
        <span className="min-w-0 flex-1 truncate py-1.5 font-semibold">{q.stem}</span>
        <span
          className={cn(
            'hidden shrink-0 items-center gap-1 border-2 border-outline px-2 text-sm font-bold sm:flex',
            ok ? 'bg-emerald text-ink' : blank ? 'bg-surface-3 text-parchment' : 'bg-ruby text-ink',
          )}
        >
          {ok ? 'Correta' : blank ? 'Em branco' : 'Incorreta'}
        </span>
        <PixelIcon
          name="arrowright"
          size={16}
          className={cn('mr-2 shrink-0 transition-transform', open ? '-rotate-90' : 'rotate-90')}
        />
      </button>
      {open ? (
        <div className="grid gap-3 bg-parchment p-3 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <p className="mb-2 text-sm whitespace-pre-line">{q.stem}</p>
            <ul className="flex flex-col gap-1">
              {q.options.map((o, i) => {
                const right = i === q.correctIndex;
                const chosenWrong = i === q.chosenIndex && !right;
                return (
                  <li
                    key={i}
                    className={cn(
                      'flex items-start gap-2 border-2 px-2 py-1 text-sm',
                      right
                        ? 'border-emerald-dark bg-emerald/50 font-bold'
                        : chosenWrong
                          ? 'border-ruby-dark bg-ruby/30'
                          : 'border-parchment-3 bg-paper-soft',
                    )}
                  >
                    {right ? (
                      <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" />
                    ) : chosenWrong ? (
                      <PixelIcon name="close" size={16} className="mt-0.5 shrink-0" />
                    ) : null}
                    <span>
                      {LETTERS[i]}) {o}
                      {i === q.chosenIndex ? <em className="ml-1 text-xs">(sua resposta)</em> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
              <span>
                {q.topic ? `${q.topic} · ` : ''}
                {DIFF[q.difficulty]} ·{' '}
                {q.origin === 'inedita'
                  ? 'questão inédita gerada por IA'
                  : q.origin === 'oficial'
                    ? `questão oficial${q.sourceLabel ? ` (${q.sourceLabel})` : ''}`
                    : 'questão adaptada'}
              </span>
              {q.suspended ? (
                <span className="border-2 border-ruby-dark bg-ruby/30 px-1 font-bold text-ruby-dark">
                  Retirada após revisão
                </span>
              ) : null}
              <ReportButton targetType="question" targetId={q.id} compact className="ml-auto" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <div>
                <p className="flex items-center gap-1 font-display font-bold text-ruby-dark">
                  <PixelIcon name="openbook" size={18} /> Comentário:
                </p>
                <p>{q.explanation}</p>
              </div>
              {q.chosenIndex !== null && !ok && q.distractors[q.chosenIndex] ? (
                <div>
                  <p className="font-display font-bold text-ruby-dark">
                    Por que a {LETTERS[q.chosenIndex]} está errada:
                  </p>
                  <p>{q.distractors[q.chosenIndex]}</p>
                </div>
              ) : null}
              {q.tip ? (
                <div className="border-t-2 border-parchment-3 pt-2">
                  <p className="flex items-center gap-1 font-display font-bold text-ruby-dark">
                    <PixelIcon name="target" size={18} /> Dica de prova:
                  </p>
                  <p>{q.tip}</p>
                </div>
              ) : null}
            </div>
            <OracleSprite scale={2} className="hidden shrink-0 self-end lg:block" />
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** T62 — Resultado da Avaliação Comentada (correção determinística no servidor). */
export function ResultPage() {
  const { attemptId = '' } = useParams();
  const q = useResult(attemptId);
  const dash = useDashboard();
  const nav = useNavigate();
  const [tab, setTab] = useState('correcao');
  const [filter, setFilter] = useState<'all' | 'ok' | 'bad'>('all');
  const [expandAll, setExpandAll] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  useDocumentTitle('Resultado da Avaliação');
  const review = useAction(
    (subjectId?: string) => api<AttemptDto>('/api/arena/bestiary', { body: subjectId ? { subjectId } : {} }),
    { onDone: (x) => nav(`/app/questoes/${x.id}`) },
  );
  const retry = useAction(
    () => api<AttemptDto>(`/api/lessons/${q.data?.lesson?.id}/attempt`, { method: 'POST' }),
    {
      onDone: (x) => nav(`/app/questoes/${x.id}`),
    },
  );

  if (q.isLoading) return <Skeleton className="h-[600px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const r = q.data;
  const at = r.attempt;
  const v = verdict(at.scorePct);
  const shown = r.questions
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => filter === 'all' || (filter === 'ok' ? x.correct === true : x.correct !== true));
  const wrong = r.questions.filter((x) => x.correct === false).length;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="swords" size={32} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
          Resultado da Avaliação Comentada
        </h1>
        <nav
          aria-label="Trilha"
          className="ml-auto flex flex-wrap items-center gap-1 font-display text-sm text-parchment"
        >
          <Link to="/app/academia" className="hover:text-gold">
            Academia Legacy
          </Link>
          {r.subject ? (
            <>
              ›{' '}
              <Link to={`/app/academia/${r.subject.id}`} className="hover:text-gold">
                {r.subject.name}
              </Link>
            </>
          ) : null}
          {r.lesson ? (
            <>
              ›{' '}
              <Link to={`/app/academia/aula/${r.lesson.id}`} className="hover:text-gold">
                {r.lesson.title}
              </Link>
            </>
          ) : null}
          › <span className="text-gold">Resultado</span>
        </nav>
      </header>

      <div className="grid gap-3 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <section className="frame frame-parchment flex items-center gap-3">
            <PixelIcon name="openbook" size={48} />
            <div className="min-w-0">
              <h2 className="font-display text-xl leading-tight font-bold">{r.lesson?.title ?? at.title}</h2>
              <p className="text-sm text-ink-soft">
                {r.subject?.name ?? (at.kind === 'simulado' ? 'Simulado' : 'Treino')}
              </p>
            </div>
          </section>
          <section className="frame frame-gold-night relative flex items-center gap-2 overflow-hidden text-parchment">
            <HeroSprite avatar={dash.data?.hero.avatar} scale={3} className="shrink-0" />
            <div className="flex flex-1 flex-col items-center border-[3px] border-gold-dark bg-parchment px-2 py-2 text-center text-ink">
              <span className={cn('px-3 font-display font-bold text-gold-light', 'bg-ruby-dark')}>
                DESEMPENHO GERAL
              </span>
              <PixelIcon name="trophy" size={36} className="mt-1" />
              <span className="font-display text-6xl leading-none font-bold text-emerald-dark">
                {Math.round(at.scorePct * 100)}%
              </span>
              <span className="text-sm font-semibold">
                {at.correct} de {at.total} questões corretas
              </span>
              {at.penalty ? (
                <span className="text-xs">Nota líquida (errada anula certa): {at.netScore}</span>
              ) : null}
              <span className={cn('mt-1 px-3 font-display font-bold text-parchment', v.tone)}>{v.text}</span>
            </div>
          </section>
          <section className="frame frame-parchment grid grid-cols-4 divide-x-2 divide-parchment-3 p-0">
            {(
              [
                ['target', at.total, 'Questões'],
                ['check', at.correct, 'Acertos'],
                ['close', at.wrong, 'Erros'],
                ['hourglass', fmtDuration(at.durationSec), 'Tempo'],
              ] as const
            ).map(([icon, val, l]) => (
              <div key={l} className="flex flex-col items-center py-2">
                <PixelIcon name={icon} size={28} />
                <span className="font-display text-2xl font-bold">{val}</span>
                <span className="text-xs">{l}</span>
              </div>
            ))}
          </section>
          <section className="frame frame-violet flex gap-3 text-parchment">
            <PixelIcon name="chest" size={56} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="mb-1 font-display text-lg font-bold text-gold">Recompensas da Avaliação</h2>
              {r.reward ? (
                <RewardChips reward={r.reward} />
              ) : (
                <p className="text-sm">{r.rewardNote ?? 'Sem recompensa nesta entrega.'}</p>
              )}
              {r.reward?.achievements.length ? (
                <p className="mt-1 flex items-center gap-1 text-sm text-gold-light">
                  <PixelIcon name="trophy" size={18} /> {r.reward.achievements.join(', ')}
                </p>
              ) : null}
            </div>
          </section>
          {r.subject ? (
            <section className="frame frame-parchment">
              <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
                <PixelIcon name="openbook" size={24} /> Progresso da Disciplina
              </h2>
              <p className="flex justify-between text-sm font-semibold">
                {r.subject.name} <span>{pct(r.subject.progress)}</span>
              </p>
              <span className="pixel-bar mt-1 block h-3" aria-hidden="true">
                <span className="bg-emerald" style={{ width: `${(r.subject.progress ?? 0) * 100}%` }} />
              </span>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-sm">
                <dt className="flex items-center gap-1">
                  <PixelIcon name="swords" size={16} /> Aulas concluídas
                </dt>
                <dd className="font-bold">
                  {r.subject.lessonsDone} de {r.subject.lessonsTotal}
                </dd>
                <dt className="flex items-center gap-1">
                  <PixelIcon name="scroll" size={16} /> Avaliação média
                </dt>
                <dd className="font-bold">{pct(r.subject.avgScore)}</dd>
                <dt className="flex items-center gap-1">
                  <PixelIcon name="coin" size={16} /> Domínio da disciplina
                </dt>
                <dd className="font-bold text-gold-dark">{mastery(r.subject.avgScore)}</dd>
              </dl>
            </section>
          ) : null}
        </div>

        <section className="frame frame-gold-night min-w-0 text-parchment">
          <Tabs
            label="Resultado"
            value={tab}
            onChange={setTab}
            items={[
              {
                id: 'correcao',
                label: 'Correção Comentada',
                icon: 'scroll',
                content: (
                  <div className="mt-2">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="font-display">Visualizar:</span>
                      {(
                        [
                          ['all', `Todas (${r.questions.length})`],
                          ['ok', `Corretas (${at.correct})`],
                          ['bad', `Incorretas (${at.wrong + at.blank})`],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={filter === id}
                          onClick={() => setFilter(id)}
                          className={cn(
                            'border-2 border-outline px-3 py-1 font-display font-bold',
                            filter === id ? 'bg-gold text-ink' : 'bg-surface-2',
                          )}
                        >
                          {label}
                        </button>
                      ))}
                      <label className="ml-auto flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={expandAll}
                          onChange={(e) => setExpandAll(e.target.checked)}
                          className="h-5 w-5 accent-[var(--color-gold)]"
                        />
                        Expandir todas
                      </label>
                    </div>
                    <ol className="flex flex-col gap-1.5 text-ink">
                      {shown.map(({ x, i }) => (
                        <QuestionItem
                          key={x.id}
                          q={x}
                          n={i + 1}
                          open={expandAll || open === i}
                          onToggle={() => setOpen(open === i ? null : i)}
                        />
                      ))}
                    </ol>
                  </div>
                ),
              },
              {
                id: 'analise',
                label: 'Análise de Desempenho',
                icon: 'chart',
                content: (
                  <div className="mt-2 grid gap-3 lg:grid-cols-2">
                    <div className="frame frame-sm frame-parchment">
                      <p className="mb-1 font-display font-bold">Por assunto</p>
                      {r.byTopic.map((t) => (
                        <Meter
                          key={t.topic}
                          label={t.topic}
                          value={t.correct / t.total}
                          text={`${t.correct}/${t.total}`}
                          tone={t.correct / t.total >= 0.7 ? 'bg-emerald' : 'bg-ruby'}
                          className="py-0.5"
                        />
                      ))}
                    </div>
                    <div className="frame frame-sm frame-parchment">
                      <p className="mb-1 font-display font-bold">Por dificuldade</p>
                      {r.byDifficulty.map((t) => (
                        <Meter
                          key={t.difficulty}
                          label={DIFF[t.difficulty]}
                          value={t.correct / t.total}
                          text={`${t.correct}/${t.total}`}
                          tone="bg-blue"
                          className="py-0.5"
                        />
                      ))}
                      {r.bySubject.length > 1 ? (
                        <>
                          <p className="mt-2 mb-1 font-display font-bold">Por disciplina</p>
                          {r.bySubject.map((t) => (
                            <Meter
                              key={t.subjectId}
                              label={t.name}
                              value={t.correct / t.total}
                              text={`${t.correct}/${t.total}`}
                              tone="bg-violet"
                              className="py-0.5"
                            />
                          ))}
                        </>
                      ) : null}
                    </div>
                  </div>
                ),
              },
              {
                id: 'revisoes',
                label: 'Revisões Sugeridas',
                icon: 'books',
                content: (
                  <div className="mt-2 flex flex-col gap-2">
                    {wrong === 0 ? (
                      <p>Nenhum erro nesta avaliação. Mantenha a revisão espaçada dos flashcards.</p>
                    ) : (
                      <>
                        <p>
                          Você errou {wrong} questão(ões). Elas foram para o Bestiário de Erros até serem
                          derrotadas.
                        </p>
                        {r.suggestedLessons.map((s) => (
                          <Link
                            key={s.id}
                            to={`/app/academia/aula/${s.id}?aba=resumo`}
                            className="frame frame-sm frame-parchment flex items-center gap-2 hover:brightness-105"
                          >
                            <PixelIcon name="openbook" size={22} /> Revisar: <b>{s.title}</b>
                            {s.topic ? <span className="text-xs text-ink-soft">({s.topic})</span> : null}
                          </Link>
                        ))}
                      </>
                    )}
                    <PixelLinkButton to="/app/revisoes" variant="secondary" icon="cycle">
                      Abrir Revisões (flashcards)
                    </PixelLinkButton>
                  </div>
                ),
              },
              {
                id: 'proximos',
                label: 'Próximos Passos',
                icon: 'target',
                content: (
                  <ul className="mt-2 flex flex-col gap-2">
                    {r.nextLesson ? (
                      <li className="frame frame-sm frame-parchment flex items-center gap-2">
                        <PixelIcon name="play" size={22} /> Próxima aula:{' '}
                        <b className="flex-1">{r.nextLesson.title}</b>
                        <PixelLinkButton
                          to={`/app/academia/aula/${r.nextLesson.id}/plano`}
                          size="sm"
                          icon="arrowright"
                        >
                          Abrir
                        </PixelLinkButton>
                      </li>
                    ) : null}
                    {wrong ? (
                      <li className="frame frame-sm frame-parchment flex items-center gap-2">
                        <PixelIcon name="slime" size={22} />{' '}
                        <span className="flex-1">Enfrentar as questões erradas no Bestiário.</span>
                        <PixelButton
                          size="sm"
                          variant="danger"
                          icon="swords"
                          loading={review.isPending}
                          onClick={() => review.mutate(r.subject?.id)}
                        >
                          Enfrentar
                        </PixelButton>
                      </li>
                    ) : null}
                    {r.lesson && at.kind === 'licao' ? (
                      <li className="frame frame-sm frame-parchment flex items-center gap-2">
                        <PixelIcon name="cycle" size={22} />{' '}
                        <span className="flex-1">Refazer a avaliação (treino, sem nova recompensa).</span>
                        <PixelButton
                          size="sm"
                          variant="secondary"
                          icon="cycle"
                          loading={retry.isPending}
                          onClick={() => retry.mutate(undefined)}
                        >
                          Refazer
                        </PixelButton>
                      </li>
                    ) : null}
                    <li className="frame frame-sm frame-parchment flex items-center gap-2">
                      <PixelIcon name="target" size={22} />{' '}
                      <span className="flex-1">Teste-se em um simulado com o formato do edital.</span>
                      <PixelLinkButton to="/app/simulados" size="sm" variant="secondary" icon="hourglass">
                        Simulados
                      </PixelLinkButton>
                    </li>
                  </ul>
                ),
              },
            ]}
          />
        </section>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <PixelLinkButton
          to={r.lesson ? `/app/academia/aula/${r.lesson.id}` : '/app/questoes'}
          variant="secondary"
          size="lg"
          icon="arrowleft"
        >
          {r.lesson ? 'Voltar à Aula' : 'Voltar à Arena'}
        </PixelLinkButton>
        <PixelButton
          variant="ai"
          size="lg"
          icon="cycle"
          disabled={wrong === 0}
          loading={review.isPending}
          onClick={() => review.mutate(r.subject?.id)}
        >
          Revisar Questões Erradas ({wrong})
        </PixelButton>
        <PixelLinkButton
          to={r.lesson ? `/app/academia/aula/${r.lesson.id}?aba=resumo` : '/app/biblioteca'}
          variant="secondary"
          size="lg"
          icon="books"
        >
          Revisar Conteúdo
        </PixelLinkButton>
        {r.nextLesson ? (
          <PixelLinkButton to={`/app/academia/aula/${r.nextLesson.id}/plano`} size="lg" icon="play">
            Próxima Aula
          </PixelLinkButton>
        ) : (
          <PixelLinkButton to="/app/questoes" size="lg" icon="swords">
            Arena de Questões
          </PixelLinkButton>
        )}
      </div>
    </>
  );
}
