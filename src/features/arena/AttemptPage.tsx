import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { AttemptDto, ResultDto } from '@shared/api';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { akeys, rewardText, useAttempt, useProgressRefresh } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton } from '@/components/ui/Button';
import { ErrorState, Skeleton, useToast } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { fmtDuration, useNow } from '@/features/academia/kit';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const DIFF = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' } as const;
const KIND = {
  licao: 'Avaliação da Aula',
  treino: 'Treino',
  simulado: 'Simulado',
  revisao: 'Bestiário de Erros',
} as const;
/** Dicas de estratégia (nunca revelam a resposta — o Oráculo fica em silêncio sobre o conteúdo). */
const TIPS = [
  'Leia o comando com calma: a questão pede a alternativa correta ou a incorreta?',
  'Desconfie de termos absolutos como “sempre”, “nunca”, “somente” e “exclusivamente”.',
  'Elimine primeiro as alternativas claramente erradas e compare as que restarem.',
  'Atenção às exceções da lei: “salvo”, “exceto”, “ressalvado”, “independentemente”.',
  'Releia o enunciado procurando a palavra-chave do assunto cobrado.',
  'Na dúvida entre duas, pergunte-se qual contraria um conceito central da aula.',
  'Gerencie o tempo: marque a questão e volte a ela no final.',
];

/** T61 — Arena de Questões: avaliação com gabarito no servidor e prazo controlado pelo servidor. */
export function AttemptPage() {
  const { attemptId = '' } = useParams();
  const q = useAttempt(attemptId);
  const nav = useNavigate();
  useDocumentTitle(q.data?.title ?? 'Arena de Questões');
  useEffect(() => {
    if (q.data?.submittedAt) nav(`/app/questoes/${q.data.id}/resultado`, { replace: true });
  }, [q.data, nav]);
  if (q.isLoading) return <Skeleton className="h-[560px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (q.data.submittedAt || q.data.questions.length === 0) return null;
  return <AttemptRunner key={q.data.id} a={q.data} />;
}

function AttemptRunner({ a }: { a: AttemptDto }) {
  const attemptId = a.id;
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const refresh = useProgressRefresh();
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(a.questions.map((x) => [x.id, x.chosenIndex])),
  );
  const [flags, setFlags] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(a.questions.map((x) => [x.id, x.flagged])),
  );
  // Diferença entre o relógio do servidor e o do navegador (o prazo é do servidor).
  const [offset] = useState(() => Date.parse(a.serverNow) - Date.now());
  const [confirm, setConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitted = useRef(false);
  const tick = useNow(true);

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    try {
      const r = await api<ResultDto>(`/api/attempts/${attemptId}/submit`, { method: 'POST' });
      qc.setQueryData(akeys.result(attemptId), r);
      void qc.invalidateQueries({ queryKey: akeys.attempt(attemptId) });
      refresh();
      const msg = rewardText(r.reward);
      if (msg) toast.push('success', msg);
      nav(`/app/questoes/${attemptId}/resultado`, { replace: true });
    } catch (e) {
      submitted.current = false;
      setSubmitting(false);
      toast.push('error', errorMessage(e));
    }
  }, [attemptId, nav, qc, refresh, toast]);

  const remaining = a.deadline ? Math.floor((Date.parse(a.deadline) - (tick + offset)) / 1000) : null;
  const elapsed = Math.max(0, Math.floor((tick + offset - Date.parse(a.startedAt)) / 1000));
  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !submitted.current) {
      toast.push('info', 'O tempo terminou. Entregando suas respostas…');
      void submit();
    }
  }, [remaining, submit, toast]);

  const save = useCallback(
    async (questionId: string, chosenIndex: number | null, flagged?: boolean) => {
      try {
        await api(`/api/attempts/${attemptId}/answers`, {
          method: 'PUT',
          body: { questionId, chosenIndex, flagged },
        });
      } catch (e) {
        if (e instanceof ApiRequestError && e.code === 'time_over') void submit();
        else toast.push('error', errorMessage(e));
      }
    },
    [attemptId, submit, toast],
  );

  const question = a.questions[idx];
  const choose = useCallback(
    (i: number) => {
      if (!question) return;
      const v = answers[question.id] === i ? null : i;
      setAnswers((s) => ({ ...s, [question.id]: v }));
      void save(question.id, v);
    },
    [answers, question, save],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || confirm) return;
      const k = e.key.toUpperCase();
      const li = LETTERS.indexOf(k);
      if (li >= 0) choose(li);
      else if (e.key === 'ArrowRight') setIdx((i) => Math.min(a.questions.length - 1, i + 1));
      else if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [a, choose, confirm]);

  const mode = useMemo(() => {
    const c = { facil: 0, media: 0, dificil: 0 };
    for (const x of a.questions) c[x.difficulty]++;
    return (Object.entries(c).sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'media') as keyof typeof DIFF;
  }, [a]);

  if (!question) return null;
  const answered = a.questions.filter((x) => answers[x.id] !== null && answers[x.id] !== undefined).length;
  const blanks = a.questions.length - answered;
  const flagged = a.questions.filter((x) => flags[x.id]).length;
  const urgent = remaining !== null && remaining <= 300;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="swords" size={32} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
          Arena de Questões <span className="text-parchment">— {KIND[a.kind]}</span>
        </h1>
        {a.subjectName ? (
          <p className="frame frame-sm ml-auto flex items-center gap-2 bg-surface font-display text-parchment">
            <PixelIcon name="temple" size={22} /> {a.subjectName}
            {a.lessonId ? (
              <>
                {' '}
                ›{' '}
                <Link to={`/app/academia/aula/${a.lessonId}`} className="hover:text-gold">
                  aula
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </header>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="frame frame-parchment min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-3 border-b-2 border-parchment-3 pb-2">
            <PixelIcon name="openbook" size={48} />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl leading-tight font-bold">{a.title}</h2>
              <p className="text-sm text-ink-soft">
                {a.total} questões | Múltipla escolha | Dificuldade:{' '}
                <span className="bg-gold px-1 font-bold text-ink">{DIFF[mode]}</span>
                {a.penalty ? ' | Uma errada anula uma certa' : ''}
              </p>
            </div>
            {a.rewardPreview ? (
              <span className="flex items-center gap-1 border-2 border-outline bg-violet-dark px-3 py-1 font-display text-lg font-bold text-gold-light">
                <PixelIcon name="trophy" size={24} /> até +{a.rewardPreview.xp} XP
              </span>
            ) : null}
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="border-2 border-outline bg-ruby-dark px-3 py-1 font-display text-lg font-bold text-gold-light">
              Questão {idx + 1} de {a.questions.length}
            </span>
            <span className="ml-auto border-2 border-parchment-3 px-2 text-xs">
              ID: #{question.id.slice(0, 6).toUpperCase()}
            </span>
            <span className="border-2 border-outline bg-gold px-2 text-sm font-bold">
              {DIFF[question.difficulty]}
            </span>
            <span className="border-2 border-outline bg-violet-dark px-2 text-xs font-bold text-parchment">
              {question.origin === 'inedita'
                ? 'Inédita (IA)'
                : question.origin === 'adaptada'
                  ? 'Adaptada'
                  : 'Oficial'}
            </span>
          </div>
          {question.topic ? <p className="mb-1 text-xs text-ink-soft">Assunto: {question.topic}</p> : null}
          {question.sourceLabel ? (
            <p className="mb-1 text-xs font-semibold text-ink-soft">Fonte: {question.sourceLabel}</p>
          ) : null}
          <p className="mb-3 border-2 border-parchment-3 bg-paper-soft p-3 text-lg leading-relaxed whitespace-pre-line">
            {question.stem}
          </p>

          <ul
            className="flex flex-col gap-2"
            role="radiogroup"
            aria-label={`Alternativas da questão ${idx + 1}`}
          >
            {question.options.map((o, i) => {
              const sel = answers[question.id] === i;
              return (
                <li key={i}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={sel}
                    onClick={() => choose(i)}
                    className={cn(
                      'flex w-full items-center gap-3 border-[3px] p-2 text-left transition-colors',
                      sel
                        ? 'border-emerald-dark bg-emerald text-ink'
                        : 'border-outline/50 bg-[#f7ecd2] hover:border-gold-dark',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center border-[3px] border-outline font-display text-2xl font-bold',
                        sel ? 'bg-parchment' : 'bg-blue-dark text-parchment',
                      )}
                    >
                      {sel ? <PixelIcon name="check" size={22} /> : LETTERS[i]}
                    </span>
                    <span className="flex-1">{o}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="flex flex-col gap-3">
          <section className="frame frame-gold-night text-parchment">
            <h2 className="font-display text-xl font-bold text-gold">Progresso da Avaliação</h2>
            <div className="mt-1 flex items-center gap-2">
              <span
                className="pixel-bar h-4 flex-1"
                aria-label={`${answered} de ${a.questions.length} respondidas`}
              >
                <span className="bg-emerald" style={{ width: `${(answered / a.questions.length) * 100}%` }} />
              </span>
              <span className="font-display text-lg font-bold">
                {Math.round((answered / a.questions.length) * 100)}%
              </span>
            </div>
            <div className="mt-2 flex items-center gap-3 border-t-2 border-surface-3 pt-2">
              <PixelIcon name="hourglass" size={44} />
              <div>
                <p className="font-display font-bold">
                  {remaining !== null ? 'Tempo Restante' : 'Tempo decorrido'}
                </p>
                <p
                  className={cn('font-mono text-3xl font-bold', urgent ? 'text-ruby' : 'text-emerald')}
                  aria-live="off"
                >
                  {fmtDuration(Math.max(0, remaining ?? elapsed))}
                </p>
              </div>
            </div>
          </section>
          <section className="frame frame-gold-night text-parchment">
            <h2 className="mb-2 font-display text-xl font-bold text-gold">Navegação das Questões</h2>
            <ol className="grid grid-cols-5 gap-1.5">
              {a.questions.map((x, i) => {
                const done = answers[x.id] !== null && answers[x.id] !== undefined;
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => setIdx(i)}
                      aria-current={i === idx ? 'true' : undefined}
                      aria-label={`Questão ${i + 1}${done ? ', respondida' : ''}${flags[x.id] ? ', marcada' : ''}`}
                      className={cn(
                        'relative flex h-10 w-full items-center justify-center gap-0.5 border-[3px] border-outline font-display text-lg font-bold',
                        i === idx ? 'bg-gold text-ink' : done ? 'bg-emerald-dark' : 'bg-surface-2',
                      )}
                    >
                      {i + 1}
                      {done && i !== idx ? <PixelIcon name="check" size={12} /> : null}
                      {flags[x.id] ? (
                        <span
                          className="absolute -top-1.5 -right-1.5 h-3 w-3 border-2 border-outline bg-ruby"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ol>
            <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              <li className="flex items-center gap-1">
                <span className="h-3 w-3 border-2 border-outline bg-emerald-dark" /> Respondida
              </li>
              <li className="flex items-center gap-1">
                <span className="h-3 w-3 border-2 border-outline bg-gold" /> Atual
              </li>
              <li className="flex items-center gap-1">
                <span className="h-3 w-3 border-2 border-outline bg-surface-2" /> Não respondida
              </li>
              <li className="flex items-center gap-1">
                <span className="h-3 w-3 border-2 border-outline bg-ruby" /> Marcada
              </li>
            </ul>
          </section>
          <section className="frame frame-parchment flex gap-2">
            <OracleSprite scale={2.5} className="shrink-0" />
            <div>
              <p className="w-fit bg-violet-dark px-2 font-display font-bold text-gold-light">
                Dica do Oráculo
              </p>
              <p className="mt-1 text-sm">{TIPS[idx % TIPS.length]}</p>
              <p className="mt-1 text-[0.7rem] text-ink-soft">
                Durante avaliações o Oráculo não revela respostas.
              </p>
            </div>
          </section>
        </aside>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-[1fr_1fr_1fr_1.25fr]">
        <PixelButton
          variant="secondary"
          size="lg"
          icon="arrowleft"
          disabled={idx === 0}
          onClick={() => setIdx(idx - 1)}
        >
          Anterior
        </PixelButton>
        <PixelButton
          variant="gold"
          size="lg"
          icon="bookmark"
          aria-pressed={!!flags[question.id]}
          onClick={() => {
            const v = !flags[question.id];
            setFlags((s) => ({ ...s, [question.id]: v }));
            void save(question.id, answers[question.id] ?? null, v);
          }}
        >
          {flags[question.id] ? 'Desmarcar questão' : 'Marcar questão'}
        </PixelButton>
        <PixelButton
          variant="secondary"
          size="lg"
          icon="arrowright"
          disabled={idx >= a.questions.length - 1}
          onClick={() => setIdx(idx + 1)}
        >
          Próxima questão
        </PixelButton>
        <PixelButton
          size="lg"
          icon="check"
          loading={submitting}
          onClick={() => (blanks || flagged ? setConfirm(true) : void submit())}
        >
          Finalizar {a.kind === 'simulado' ? 'Simulado' : 'Avaliação'}
        </PixelButton>
      </div>
      <p className="mt-2 text-center text-xs text-muted">
        Atalhos: teclas A–E escolhem a alternativa; setas ← → navegam. Respostas são salvas automaticamente.
      </p>

      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          void submit();
        }}
        title="Entregar agora?"
        variant="primary"
        confirmLabel="Entregar"
        loading={submitting}
        description={
          <>
            {blanks ? <p>Você deixou {blanks} questão(ões) em branco.</p> : null}
            {flagged ? <p>Há {flagged} questão(ões) marcada(s) para revisar.</p> : null}
            <p className="mt-1">
              Depois da entrega você verá o gabarito comentado; as respostas não podem ser alteradas.
            </p>
          </>
        }
      />
    </>
  );
}
