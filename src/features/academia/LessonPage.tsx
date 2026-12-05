import { useEffect, useRef, useState } from 'react';
import {
  Checkpoint,
  Connections,
  Feynman,
  FlashcardDeck,
  Hook,
  Infographic,
  LessonMindMap,
  Mnemonics,
} from './studio';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { AttemptDto, LessonDto, OracleSendResultDto, RewardDto, VideoDto } from '@shared/api';
import {
  LESSON_STEPS,
  LEVEL_LABEL,
  type LessonContent,
  type LessonLevel,
  type LessonStep,
} from '@shared/schemas/academia';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { akeys, rewardText, useAction, useLesson } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton, useToast } from '@/components/ui/Feedback';
import { Tabs } from '@/components/ui/Navigation';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { LevelPicker } from './LevelPicker';
import { ReportButton } from '@/features/system/ReportButton';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { SafeMarkdown } from '@/features/oracle/SafeMarkdown';
import { cn } from '@/lib/cn';
import { AiWorking, fmtDuration, pct, subjectIcon } from './kit';
import { lessonNumber } from './LessonPlanPage';

const STEP_LABEL: Record<LessonStep, string> = {
  introducao: 'Introdução',
  objetivos: 'Objetivos',
  fundamentos: 'Fundamentos',
  exemplos: 'Exemplos',
  videoaulas: 'Videoaulas',
  exercicios: 'Exercícios',
  resumo: 'Resumo',
  avaliacao: 'Avaliação',
};
const STEP_TAB: Record<LessonStep, string> = {
  introducao: 'conteudo',
  objetivos: 'conteudo',
  fundamentos: 'conteudo',
  exemplos: 'exemplos',
  videoaulas: 'conteudo',
  exercicios: 'questoes',
  resumo: 'resumo',
  avaliacao: 'questoes',
};

function Section({
  n,
  heading,
  body,
  checkpoint,
}: {
  n: number;
  heading: string;
  body: string;
  checkpoint?: { question: string; answer: string } | null;
}) {
  return (
    <article className="mb-4">
      <h3 className="mb-1 font-display text-2xl font-bold text-ruby-dark">
        {n}. {heading}
      </h3>
      <SafeMarkdown text={body} />
      {checkpoint ? <Checkpoint n={n} question={checkpoint.question} answer={checkpoint.answer} /> : null}
    </article>
  );
}

function Diagram({ d }: { d: NonNullable<LessonContent['diagram']> }) {
  const icons: IconName[] = ['shield', 'target', 'scroll', 'eye', 'check', 'star'];
  return (
    <figure className="border-2 border-parchment-3 bg-paper-soft p-2" aria-label={d.title}>
      <figcaption className="mx-auto mb-2 w-fit bg-gold px-3 py-1 text-center font-display font-bold">
        {d.title}
      </figcaption>
      <div className="mx-2 h-3 border-2 border-outline bg-parchment-2" aria-hidden="true" />
      <ul
        className="grid gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, d.items.length)}, minmax(0, 1fr))` }}
      >
        {d.items.map((it, i) => (
          <li
            key={it.label}
            className="flex flex-col items-center border-x-2 border-b-2 border-outline bg-[#efe5cb] px-1 py-2 text-center"
          >
            <PixelIcon name={icons[i % icons.length]!} size={28} />
            <span className="font-display text-sm font-bold">{it.label}</span>
            <span className="text-[0.7rem] leading-tight text-ink-soft">{it.description}</span>
          </li>
        ))}
      </ul>
      <div className="h-3 border-2 border-outline bg-parchment-3" aria-hidden="true" />
    </figure>
  );
}

function VideoPanel({ l, onCurate, curating }: { l: LessonDto; onCurate: () => void; curating: boolean }) {
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(false);
  const v: VideoDto | undefined = l.videos[i];
  return (
    <section className="frame frame-gold-night text-parchment" id="videoaulas">
      <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
        <PixelIcon name="play" size={26} /> Videoaulas Recomendadas
      </h2>
      {v ? (
        <>
          <div className="relative flex items-center gap-1">
            <button
              type="button"
              className="hud-btn h-9 min-h-0 w-9"
              aria-label="Vídeo anterior"
              disabled={i === 0}
              onClick={() => (setI(i - 1), setPlay(false))}
            >
              <PixelIcon name="arrowleft" size={16} />
            </button>
            <div className="relative aspect-video min-w-0 flex-1 border-2 border-outline bg-night">
              {play ? (
                <iframe
                  className="h-full w-full"
                  src={`https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1&rel=0`}
                  title={v.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : (
                <button
                  type="button"
                  className="group h-full w-full"
                  onClick={() => setPlay(true)}
                  aria-label={`Assistir: ${v.title}`}
                >
                  {v.thumbnailUrl ? (
                    <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  ) : null}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <PixelIcon name="play" size={56} className="drop-shadow group-hover:scale-110" />
                  </span>
                  {v.durationSeconds ? (
                    <span className="absolute right-1 bottom-1 bg-night/90 px-1 font-display text-xs">
                      {fmtDuration(v.durationSeconds)}
                    </span>
                  ) : null}
                </button>
              )}
            </div>
            <button
              type="button"
              className="hud-btn h-9 min-h-0 w-9"
              aria-label="Próximo vídeo"
              disabled={i >= l.videos.length - 1}
              onClick={() => (setI(i + 1), setPlay(false))}
            >
              <PixelIcon name="arrowright" size={16} />
            </button>
          </div>
          <p className="mt-1 line-clamp-2 text-sm font-semibold">{v.title}</p>
          <p className="text-xs text-muted">{v.channelTitle}</p>
          <p className="mt-1 flex justify-center gap-1" aria-hidden="true">
            {l.videos.map((x, k) => (
              <span
                key={x.videoId}
                className={cn('h-2 w-2 border border-outline', k === i ? 'bg-gold' : 'bg-surface-3')}
              />
            ))}
          </p>
        </>
      ) : curating ? (
        <AiWorking
          className="!p-2"
          title="O Curador está buscando vídeos"
          detail="Busca real na YouTube Data API."
        />
      ) : (
        <div className="flex flex-col items-center gap-2 py-2 text-center text-sm">
          <p className="text-muted">
            Nenhuma videoaula selecionada ainda. A aula continua completa sem vídeo.
          </p>
          <PixelButton size="sm" variant="secondary" icon="play" onClick={onCurate}>
            Buscar videoaulas
          </PixelButton>
        </div>
      )}
    </section>
  );
}

function OracleMini({ l }: { l: LessonDto }) {
  const [text, setText] = useState('');
  const [conv, setConv] = useState<string | undefined>();
  const [reply, setReply] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    if (text.trim().length < 2) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await api<OracleSendResultDto>('/api/oracle/messages', {
        body: {
          subjectId: l.subjectId,
          conversationId: conv,
          content: `[Aula: ${l.title}] ${text.trim()}`.slice(0, 2000),
        },
      });
      setConv(r.conversationId);
      setReply(r.reply.content);
      setText('');
    } catch (e) {
      setErr(e instanceof ApiRequestError ? e.message : 'Não foi possível consultar o Oráculo.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="frame frame-violet text-parchment">
      <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
        <PixelIcon name="wizard" size={26} /> Oráculo IA
      </h2>
      <div className="flex gap-2">
        <OracleSprite scale={2} className="shrink-0" />
        <div className="frame frame-sm frame-parchment min-w-0 flex-1 text-sm">
          {busy ? (
            <p className="anim-flicker">O Oráculo está pensando…</p>
          ) : reply ? (
            <div className="max-h-56 overflow-y-auto">
              <SafeMarkdown text={reply} />
            </div>
          ) : (
            <p>Tem alguma dúvida sobre esta aula? Posso explicar, dar exemplos ou resumir o conteúdo.</p>
          )}
        </div>
      </div>
      {err ? <p className="mt-1 text-xs text-ruby">{err}</p> : null}
      <form
        className="mt-2 flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label className="sr-only" htmlFor="oracle-mini">
          Pergunta ao Oráculo
        </label>
        <input
          id="oracle-mini"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1200}
          placeholder="Digite sua pergunta…"
          className="min-h-[42px] min-w-0 flex-1 border-2 border-outline bg-surface-2 px-2 text-parchment placeholder:text-muted"
        />
        <button type="submit" className="hud-btn" aria-label="Enviar pergunta" disabled={busy}>
          <PixelIcon name="arrowright" size={20} />
        </button>
      </form>
      {conv ? (
        <Link to={`/app/oraculo`} className="mt-1 block text-right text-xs text-gold underline">
          Continuar a conversa no Oráculo
        </Link>
      ) : null}
    </section>
  );
}

/** T53 — Sala de Aula: aula completa gerada pelo Professor, com etapas persistidas. */
export function LessonPage() {
  const { lessonId = '' } = useParams();
  const [params] = useSearchParams();
  const q = useLesson(lessonId);
  const nav = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState(
    params.get('aba') === 'resumo' ? 'resumo' : params.get('aba') === 'avaliacao' ? 'questoes' : 'conteudo',
  );
  const [openGuided, setOpenGuided] = useState<number | null>(null);
  useDocumentTitle(q.data?.title ?? 'Aula');

  const setLesson = (l: LessonDto) => qc.setQueryData(akeys.lesson(lessonId), l);
  const [level, setLevel] = useState<LessonLevel | null>(null);
  const [confirmLevel, setConfirmLevel] = useState<LessonLevel | null>(null);
  const generate = useAction(
    (lv: LessonLevel | undefined) =>
      api<LessonDto>(`/api/lessons/${lessonId}/generate`, { body: lv ? { level: lv } : {} }),
    {
      failure: (l) => (l.status !== 'ready' ? (l.error ?? 'Falha ao gerar a aula.') : null),
      success: () => 'Aula escrita pelo Professor!',
      onDone: setLesson,
    },
  );
  const quiz = useAction(() => api<LessonDto>(`/api/lessons/${lessonId}/quiz`, { method: 'POST' }), {
    failure: (l) => (l.quizStatus === 'failed' ? (l.quizError ?? 'Falha ao gerar a avaliação.') : null),
    onDone: setLesson,
  });
  const videos = useAction(() => api<LessonDto>(`/api/lessons/${lessonId}/videos`, { method: 'POST' }), {
    success: (l) => (l.videos.length ? null : 'Nenhuma videoaula adequada encontrada para este tema.'),
    onDone: setLesson,
  });
  const studio = useAction(() => api<LessonDto>(`/api/lessons/${lessonId}/studio`, { method: 'POST' }), {
    success: () => 'Estúdio pronto e salvo nesta aula!',
    onDone: setLesson,
  });
  const [restoreAsk, setRestoreAsk] = useState<number | null>(null);
  const restore = useAction(
    (v: number) => api<LessonDto>(`/api/lessons/${lessonId}/versions/${v}/restore`, { method: 'POST' }),
    {
      success: (o) => `Versão ${o.version} restaurada.`,
      onDone: (o) => {
        setRestoreAsk(null);
        setLesson(o);
      },
      onFail: () => setRestoreAsk(null),
    },
  );
  const step = useAction(
    (s: LessonStep) =>
      api<LessonDto & { reward: RewardDto }>(`/api/lessons/${lessonId}/steps`, { body: { step: s } }),
    {
      success: (o) => rewardText(o.reward),
      onDone: setLesson,
    },
  );
  const attempt = useAction(() => api<AttemptDto>(`/api/lessons/${lessonId}/attempt`, { method: 'POST' }), {
    onDone: (a) => nav(`/app/questoes/${a.id}`),
  });

  // Etapas seguintes à aula pronta: avaliação (Examinador) e vídeos (Curador), uma vez por visita.
  const auto = useRef<string | null>(null);
  const l0 = q.data;
  useEffect(() => {
    if (!l0 || l0.status !== 'ready' || auto.current === l0.id) return;
    auto.current = l0.id;
    if (l0.quizStatus === 'none') quiz.mutate(undefined);
    if (l0.videos.length === 0)
      api<LessonDto>(`/api/lessons/${l0.id}/videos`, { method: 'POST' })
        .then(setLesson)
        .catch(() => undefined); // sem chave do YouTube ou sem resultados: a aula segue sem vídeo
    if (l0.readings.length === 0)
      api<LessonDto>(`/api/lessons/${l0.id}/readings`, { method: 'POST' })
        .then(setLesson)
        .catch(() => undefined); // Wikipédia indisponível: a aula segue sem leitura complementar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l0?.id, l0?.status]);

  if (q.isLoading) return <Skeleton className="h-[640px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const l = q.data;
  const c = l.content;
  const chosenLevel: LessonLevel = level ?? l.level ?? l.suggestedLevel.level;
  const doneSteps = new Set(l.steps);
  const current = LESSON_STEPS.find((s) => !doneSteps.has(s)) ?? null;
  const progress = l.steps.length / LESSON_STEPS.length;
  const subjectLessons = l.modules.reduce((a, m) => a + m.lessons.length, 0);

  const goStep = (s: LessonStep) => {
    if (s === 'avaliacao') {
      if (l.quizStatus === 'ready') attempt.mutate(undefined);
      else setTab('questoes');
      return;
    }
    setTab(STEP_TAB[s]);
    if (s === 'videoaulas')
      document.getElementById('videoaulas')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const nextStep = () => {
    if (!current) return;
    if (current === 'avaliacao') return goStep('avaliacao');
    step.mutate(current, {
      onSuccess: () => {
        const idx = LESSON_STEPS.indexOf(current);
        const nx = LESSON_STEPS[idx + 1];
        if (nx && nx !== 'avaliacao') goStep(nx);
        else setTab('questoes');
      },
    });
  };

  const sidebar = (
    <aside className="flex flex-col gap-3 self-start">
      <section className="frame frame-gold-night text-parchment">
        <div className="flex items-center gap-2">
          <PixelIcon name={subjectIcon(l.subjectName)} size={40} />
          <div className="min-w-0">
            <Link
              to={`/app/academia/${l.subjectId}`}
              className="block font-display text-lg leading-tight font-bold text-gold hover:underline"
            >
              {l.subjectName}
            </Link>
            <p className="text-xs text-muted">
              {l.modules.length} módulos • {subjectLessons} aulas
            </p>
          </div>
        </div>
        <span className="pixel-bar mt-2 block h-3" aria-hidden="true">
          <span className="bg-emerald" style={{ width: `${l.subjectProgress * 100}%` }} />
        </span>
        <p className="mt-1 text-sm">Progresso: {pct(l.subjectProgress)}</p>
      </section>
      <nav
        aria-label="Módulos e aulas"
        className="frame frame-gold-night max-h-[520px] overflow-y-auto text-parchment"
      >
        <ul className="flex flex-col gap-1">
          {l.modules.map((m, mi) => {
            const done = m.lessons.length > 0 && m.lessons.every((x) => x.done);
            const here = m.id === l.moduleId;
            return (
              <li key={m.id}>
                <details open={here}>
                  <summary
                    className={cn(
                      'flex cursor-pointer list-none items-center gap-2 border-2 px-2 py-1.5 font-display text-sm font-bold',
                      here ? 'border-outline bg-gold text-ink' : 'border-surface-3 bg-surface-2',
                    )}
                  >
                    <PixelIcon name={done ? 'check' : here ? 'wizard' : 'castle'} size={20} />
                    <span className="min-w-0 flex-1 truncate">
                      Módulo {String(mi + 1).padStart(2, '0')} –{' '}
                      {m.title.replace(/^m[óo]dulo\s*\d+\s*[–—-]\s*/i, '')}
                    </span>
                  </summary>
                  <ol className="mt-1 flex flex-col gap-0.5 pl-2">
                    {m.lessons.map((x, i) => (
                      <li key={x.id}>
                        <Link
                          to={`/app/academia/aula/${x.id}`}
                          aria-current={x.current ? 'page' : undefined}
                          className={cn(
                            'flex items-center gap-2 px-1.5 py-1 text-sm',
                            x.current ? 'border-2 border-gold bg-gold/25 font-bold' : 'hover:bg-surface-3',
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                              x.done
                                ? 'border-emerald bg-emerald'
                                : x.current
                                  ? 'border-gold'
                                  : 'border-muted',
                            )}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            Aula {String(i + 1).padStart(2, '0')} – {x.title}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );

  if (l.status !== 'ready' || !c) {
    return (
      <div className="grid gap-3 xl:grid-cols-[300px_minmax(0,1fr)]">
        {sidebar}
        <section className="frame frame-parchment">
          <h1 className="mb-2 font-display text-2xl font-bold">
            Aula {lessonNumber(l)} — {l.title}
          </h1>
          {generate.isPending || l.status === 'generating' ? (
            <AiWorking
              title="O Professor está escrevendo esta aula"
              detail="Teoria detalhada, exemplos e contraexemplos, exercícios guiados, erros frequentes, resumo e flashcards."
            />
          ) : (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <OracleSprite scale={4} />
              <p className="max-w-lg">
                {l.status === 'failed' && l.error
                  ? l.error
                  : 'Esta aula ainda não foi escrita. O Professor (Gemini) vai prepará-la a partir dos tópicos do edital e dos objetivos do plano.'}
              </p>
              <div className="frame frame-sm frame-gold-night">
                <LevelPicker
                  value={chosenLevel}
                  suggested={l.suggestedLevel.level}
                  reason={l.suggestedLevel.reason}
                  onChange={setLevel}
                />
              </div>
              <PixelButton size="lg" icon="quill" onClick={() => generate.mutate(chosenLevel)}>
                {l.status === 'failed' ? 'Tentar novamente' : `Gerar aula (${LEVEL_LABEL[chosenLevel]})`}
              </PixelButton>
              <PixelLinkButton to={`/app/academia/aula/${l.id}/plano`} variant="ghost" icon="scroll">
                Ver plano de aula
              </PixelLinkButton>
            </div>
          )}
        </section>
      </div>
    );
  }

  const quizBox = (
    <div className="mt-3 flex flex-col items-center gap-2 border-2 border-gold-dark bg-gold/20 p-3 text-center">
      <p className="font-display text-lg font-bold">Avaliação da Aula</p>
      {l.quizStatus === 'ready' ? (
        <>
          <p className="text-sm">
            {l.quizQuestions} questões de múltipla escolha · gabarito protegido até a entrega
            {l.bestAttempt ? ` · melhor nota: ${pct(l.bestAttempt.scorePct)}` : ''}
          </p>
          <PixelButton icon="swords" loading={attempt.isPending} onClick={() => attempt.mutate(undefined)}>
            {l.openAttemptId
              ? 'Continuar avaliação'
              : l.bestAttempt
                ? 'Refazer avaliação'
                : 'Iniciar avaliação'}
          </PixelButton>
        </>
      ) : quiz.isPending || l.quizStatus === 'generating' ? (
        <AiWorking
          className="w-full"
          title="O Examinador está elaborando a avaliação"
          detail="10 questões inéditas no estilo da banca, com gabarito comentado."
        />
      ) : (
        <>
          {l.quizError ? <p className="text-sm text-ruby-dark">{l.quizError}</p> : null}
          <PixelButton variant="ai" icon="wizard" onClick={() => quiz.mutate(undefined)}>
            Gerar avaliação
          </PixelButton>
        </>
      )}
    </div>
  );

  return (
    <>
      <nav aria-label="Trilha" className="mb-2 flex flex-wrap items-center gap-1 text-sm text-muted">
        <PixelIcon name="castle" size={18} />
        <Link to="/app/academia" className="hover:text-gold">
          Academia Legacy
        </Link>
        ›{' '}
        <Link to={`/app/academia/${l.subjectId}`} className="hover:text-gold">
          {l.subjectName}
        </Link>{' '}
        › <span className="text-parchment">{l.moduleTitle}</span>
      </nav>
      <div className="grid gap-3 xl:grid-cols-[280px_minmax(0,1fr)_320px]">
        {sidebar}
        <div className="flex min-w-0 flex-col gap-3">
          <header className="frame frame-gold-night flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-outline bg-violet-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
              <PixelIcon name="scales" size={32} />
            </span>
            <h1 className="min-w-[12rem] flex-1 font-display text-xl leading-tight font-bold text-gold text-shadow-pixel sm:text-2xl">
              Aula {lessonNumber(l)} — {l.title}
            </h1>
            {l.level ? (
              <span className="shrink-0 border-2 border-outline bg-gold px-2 py-0.5 font-display text-sm font-bold text-ink">
                {LEVEL_LABEL[l.level]}
              </span>
            ) : null}
            <ReportButton targetType="lesson" targetId={l.id} compact className="shrink-0" />
          </header>
          {generate.isPending ? (
            <AiWorking
              title={`O Professor está reescrevendo a aula no nível ${LEVEL_LABEL[confirmLevel ?? chosenLevel]}`}
              detail="A versão atual continua salva até a nova ficar pronta."
            />
          ) : null}
          <section className="frame frame-sm flex items-center gap-3 bg-surface">
            <OracleSprite scale={3} className="shrink-0" />
            <p className="frame frame-sm frame-parchment flex-1 text-sm sm:text-base">{c.intro}</p>
            <PixelIcon name="books" size={44} className="hidden shrink-0 md:block" />
          </section>
          <section className="frame frame-parchment">
            <Tabs
              label="Conteúdo da aula"
              value={tab}
              onChange={setTab}
              items={[
                {
                  id: 'conteudo',
                  label: 'Conteúdo',
                  icon: 'openbook',
                  content: (
                    <div className="mt-2">
                      <div className="mb-3 border-l-4 border-gold-dark bg-paper-soft p-3">
                        <p className="mb-1 font-display font-bold">Objetivos</p>
                        <ul className="text-sm">
                          {l.objectives.map((o) => (
                            <li key={o} className="flex gap-2">
                              <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" /> {o}
                            </li>
                          ))}
                        </ul>
                      </div>
                      {c.hook ? <Hook text={c.hook} /> : null}
                      {c.context ? (
                        <div className="mb-3">
                          <SafeMarkdown text={c.context} />
                        </div>
                      ) : null}
                      {c.sections.slice(0, 1).map((s) => (
                        <Section
                          key={s.heading}
                          n={1}
                          heading={s.heading}
                          body={s.body}
                          checkpoint={s.checkpoint}
                        />
                      ))}
                      {c.definition ? (
                        <aside className="mb-4 flex gap-3 border-2 border-gold-dark bg-[#fff5d8] p-3">
                          <PixelIcon name="openbook" size={36} className="shrink-0" />
                          <p>
                            <b>Definição ({c.definition.term})</b>: “{c.definition.text}”
                            {c.definition.source ? (
                              <span className="block text-xs text-ink-soft">
                                Fonte: {c.definition.source}
                              </span>
                            ) : null}
                          </p>
                        </aside>
                      ) : null}
                      {c.keyPoints.length || c.diagram ? (
                        <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                          {c.keyPoints.length ? (
                            <div>
                              <h3 className="mb-1 flex items-center gap-2 font-display text-xl font-bold text-ruby-dark">
                                <PixelIcon name="shield" size={24} /> Características principais
                              </h3>
                              <ul className="space-y-1">
                                {c.keyPoints.map((k) => (
                                  <li key={k} className="flex gap-2">
                                    <PixelIcon name="check" size={18} className="mt-0.5 shrink-0" />
                                    <span>{k}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          {c.diagram ? <Diagram d={c.diagram} /> : null}
                        </div>
                      ) : null}
                      {c.sections.slice(1).map((s, i) => (
                        <Section
                          key={s.heading}
                          n={i + 2}
                          heading={s.heading}
                          body={s.body}
                          checkpoint={s.checkpoint}
                        />
                      ))}
                      {c.comparison && c.comparison.rows.length ? (
                        <div className="mb-4 overflow-x-auto">
                          <p className="mb-1 font-display text-lg font-bold">{c.comparison.title}</p>
                          <table className="w-full border-2 border-outline text-sm">
                            <thead className="bg-gold">
                              <tr>
                                {c.comparison.headers.map((h) => (
                                  <th
                                    key={h}
                                    className="border-2 border-outline px-2 py-1 text-left font-display"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {c.comparison.rows.map((r, i) => (
                                <tr key={i} className={i % 2 ? 'bg-paper-soft' : 'bg-[#f3e7c9]'}>
                                  {r.map((cell, j) => (
                                    <td key={j} className="border-2 border-outline px-2 py-1 align-top">
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                      {c.examImportance ? (
                        <aside className="flex gap-3 border-2 border-violet-dark bg-[#ece4fb] p-3">
                          <PixelIcon name="star" size={28} className="shrink-0" />
                          <p>
                            <b>Importância para o concurso:</b> {c.examImportance}
                          </p>
                        </aside>
                      ) : null}
                    </div>
                  ),
                },
                {
                  id: 'exemplos',
                  label: 'Exemplos',
                  icon: 'scales',
                  content: (
                    <div className="mt-2 flex flex-col gap-3">
                      {c.examples.map((e, i) => (
                        <article key={e.title + i} className="border-2 border-emerald-dark bg-[#e3f2e6] p-3">
                          <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
                            <PixelIcon name="check" size={20} /> Exemplo {i + 1}: {e.title}
                          </p>
                          <SafeMarkdown text={e.body} />
                        </article>
                      ))}
                      {c.counterexamples.map((e, i) => (
                        <article key={e.title + i} className="border-2 border-ruby-dark bg-[#f8e0de] p-3">
                          <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
                            <PixelIcon name="close" size={20} /> Contraexemplo: {e.title}
                          </p>
                          <SafeMarkdown text={e.body} />
                        </article>
                      ))}
                      {c.mistakes.length ? (
                        <article className="border-2 border-gold-dark bg-[#fff1cf] p-3">
                          <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
                            <PixelIcon name="warning" size={20} /> Erros frequentes e pegadinhas
                          </p>
                          <ul className="list-disc pl-5">
                            {c.mistakes.map((m) => (
                              <li key={m}>{m}</li>
                            ))}
                          </ul>
                        </article>
                      ) : null}
                    </div>
                  ),
                },
                {
                  id: 'questoes',
                  label: 'Questões',
                  icon: 'swords',
                  content: (
                    <div className="mt-2">
                      <p className="mb-2 font-display text-lg font-bold">Exercícios guiados</p>
                      <ol className="flex flex-col gap-2">
                        {c.guided.map((g, i) => (
                          <li key={i} className="border-2 border-parchment-3 bg-paper-soft p-3">
                            <p className="font-semibold">
                              {i + 1}. {g.question}
                            </p>
                            {openGuided === i ? (
                              <div className="mt-2 border-t-2 border-parchment-3 pt-2 text-sm">
                                <ol className="list-decimal pl-5">
                                  {g.steps.map((s) => (
                                    <li key={s}>{s}</li>
                                  ))}
                                </ol>
                                <p className="mt-1">
                                  <b>Resposta:</b> {g.answer}
                                </p>
                              </div>
                            ) : (
                              <PixelButton
                                size="sm"
                                variant="ghost"
                                icon="eye"
                                className="mt-2"
                                onClick={() => setOpenGuided(i)}
                              >
                                Ver resolução passo a passo
                              </PixelButton>
                            )}
                          </li>
                        ))}
                      </ol>
                      {quizBox}
                    </div>
                  ),
                },
                {
                  id: 'resumo',
                  label: 'Resumo',
                  icon: 'scroll',
                  content: (
                    <div className="mt-2 print-area">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="font-display text-lg font-bold">Resumo — {l.title}</p>
                        <PixelButton size="sm" variant="secondary" icon="pdf" onClick={() => window.print()}>
                          Imprimir / salvar PDF
                        </PixelButton>
                      </div>
                      <ul className="mb-3 space-y-1">
                        {c.summary.map((s) => (
                          <li key={s} className="flex gap-2">
                            <PixelIcon name="star" size={16} className="mt-1 shrink-0" /> {s}
                          </li>
                        ))}
                      </ul>
                      {c.references.length ? (
                        <>
                          <p className="font-display font-bold">Referências</p>
                          <ul className="text-sm">
                            {c.references.map((r) => (
                              <li key={r.title} className="flex gap-2">
                                <PixelIcon name="scales" size={16} className="mt-0.5 shrink-0" />
                                <span>
                                  <b>{r.title}</b>
                                  {r.detail ? ` — ${r.detail}` : ''}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : null}
                      <p className="mt-2 text-xs text-ink-soft">
                        Conteúdo gerado por IA ({l.model ?? 'Gemini'}, versão {l.version}) a partir do edital.
                        Confira leis e súmulas na fonte oficial.
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'estudio',
                  label: 'Estúdio',
                  icon: 'wizard',
                  content: (
                    <div className="mt-2 flex flex-col gap-4" data-testid="estudio">
                      {!l.hasStudio ? (
                        studio.isPending ? (
                          <AiWorking
                            title="O Professor está montando o Estúdio desta aula"
                            detail="Mapa mental, infográfico, checkpoints, Feynman e mnemônicos a partir do texto salvo."
                          />
                        ) : (
                          <div className="flex flex-wrap items-center gap-3 border-2 border-dashed border-violet-dark bg-violet/10 p-3">
                            <PixelIcon name="wizard" size={36} />
                            <p className="min-w-[200px] flex-1 text-sm">
                              Esta aula foi escrita antes do Estúdio. Gere o mapa mental, o infográfico e os
                              checkpoints a partir do texto já salvo — bem mais barato que reescrever a aula,
                              e fica guardado.
                            </p>
                            <PixelButton variant="ai" icon="wizard" onClick={() => studio.mutate(undefined)}>
                              Montar Estúdio
                            </PixelButton>
                          </div>
                        )
                      ) : null}
                      {c.infographic ? <Infographic g={c.infographic} /> : null}
                      {c.mindMap ? <LessonMindMap m={c.mindMap} /> : null}
                      <section>
                        <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
                          <PixelIcon name="cycle" size={20} /> Flashcards da aula
                        </p>
                        <FlashcardDeck cards={c.flashcards} />
                        <PixelLinkButton to="/app/revisoes" variant="secondary" icon="cycle" className="mt-2">
                          Revisar com repetição espaçada ({l.flashcards})
                        </PixelLinkButton>
                      </section>
                      {c.feynman ? <Feynman f={c.feynman} /> : null}
                      {c.mnemonics?.length ? <Mnemonics items={c.mnemonics} /> : null}
                      {c.connections?.length ? <Connections items={c.connections} /> : null}
                    </div>
                  ),
                },
              ]}
            />
          </section>
        </div>
        <aside className="flex flex-col gap-3 self-start">
          <section className="frame frame-sm frame-gold-night text-parchment">
            <p className="flex justify-between font-display font-bold">
              Progresso da disciplina <span className="text-gold">{pct(l.subjectProgress)}</span>
            </p>
            <span className="pixel-bar mt-1 block h-3" aria-hidden="true">
              <span className="bg-emerald" style={{ width: `${l.subjectProgress * 100}%` }} />
            </span>
          </section>
          <VideoPanel l={l} curating={videos.isPending} onCurate={() => videos.mutate(undefined)} />
          <section className="frame frame-gold-night text-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
              <PixelIcon name="books" size={24} /> Materiais Complementares
            </h2>
            <ul className="divide-y-2 divide-surface-3 text-sm">
              <li className="flex items-center gap-2 py-1.5">
                <PixelIcon name="pdf" size={22} />
                <button
                  type="button"
                  className="flex-1 text-left font-semibold hover:text-gold"
                  onClick={() => setTab('resumo')}
                >
                  Resumo da Aula (imprimível)
                </button>
              </li>
              <li className="flex items-center gap-2 py-1.5">
                <PixelIcon name="cycle" size={22} />
                <Link to="/app/revisoes" className="flex-1 font-semibold hover:text-gold">
                  Flashcards ({l.flashcards})
                </Link>
              </li>
              {c.references.slice(0, 3).map((r) => (
                <li key={r.title} className="flex items-center gap-2 py-1.5">
                  <PixelIcon name="scales" size={22} />
                  <span className="flex-1 truncate">{r.title}</span>
                </li>
              ))}
            </ul>
          </section>
          {l.readings.length ? (
            <section className="frame frame-parchment">
              <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
                <PixelIcon name="atlas" size={24} /> Leitura Complementar
              </h2>
              <ul className="flex flex-col gap-2 text-sm">
                {l.readings.map((r) => (
                  <li key={r.url} className="border-2 border-parchment-3 bg-paper-soft p-2">
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-display font-bold underline"
                    >
                      {r.title} ↗
                    </a>
                    <p className="mt-0.5 line-clamp-4 text-xs">{r.extract}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-[0.7rem] text-ink-soft">
                Fonte: Wikipédia (CC BY-SA 4.0). Conteúdo enciclopédico: confira a lei e a doutrina.
              </p>
            </section>
          ) : null}
          <section className="frame frame-gold-night">
            <LevelPicker
              value={chosenLevel}
              suggested={l.suggestedLevel.level}
              reason={l.suggestedLevel.reason}
              disabled={generate.isPending}
              onChange={(lv) => {
                setLevel(lv);
                if (lv !== l.level) setConfirmLevel(lv);
              }}
            />
          </section>
          {l.versions.length ? (
            <section className="frame frame-sm frame-parchment" aria-labelledby="versoes-titulo">
              <p id="versoes-titulo" className="flex items-center gap-2 font-display font-bold">
                <PixelIcon name="bookmark" size={20} /> Versões salvas
              </p>
              <p className="text-xs text-ink-soft">Toda aula gerada fica guardada. Restaurar não usa IA.</p>
              <ul className="mt-1 flex flex-col gap-1">
                {l.versions.map((v) => (
                  <li key={v.version} className="flex items-center justify-between gap-2 text-sm">
                    <span>
                      v{v.version} · {v.level ? LEVEL_LABEL[v.level] : 'nível padrão'} ·{' '}
                      {new Date(v.createdAt).toLocaleDateString('pt-BR')}
                    </span>
                    {v.current ? (
                      <span className="text-xs font-bold text-emerald-dark">em uso</span>
                    ) : (
                      <button
                        type="button"
                        className="min-h-[32px] border-2 border-outline bg-paper-soft px-2 text-xs font-semibold"
                        disabled={restore.isPending || generate.isPending}
                        onClick={() => setRestoreAsk(v.version)}
                      >
                        Restaurar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <OracleMini l={l} />
        </aside>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)_auto] lg:items-center">
        <section className="frame frame-parchment flex items-center gap-2">
          <PixelIcon name="target" size={40} />
          <div className="min-w-0 flex-1">
            <p className="font-display font-bold">Progresso da Aula</p>
            <p className="text-xs">
              {l.steps.length} de {LESSON_STEPS.length} etapas concluídas
            </p>
            <span className="pixel-bar mt-1 block h-3" aria-hidden="true">
              <span className="bg-emerald" style={{ width: `${progress * 100}%` }} />
            </span>
          </div>
          <span className="font-display text-xl font-bold">{pct(progress)}</span>
        </section>
        <nav aria-label="Etapas da aula" className="frame frame-gold-night overflow-x-auto text-parchment">
          <ol className="flex min-w-[640px] items-start justify-between">
            {LESSON_STEPS.map((s, i) => {
              const done = doneSteps.has(s);
              const cur = s === current;
              return (
                <li key={s} className="relative flex flex-1 flex-col items-center">
                  {i > 0 ? (
                    <span
                      className={cn(
                        'absolute top-4 right-1/2 h-1 w-full',
                        doneSteps.has(LESSON_STEPS[i - 1]!) ? 'bg-emerald' : 'bg-surface-3',
                      )}
                      aria-hidden="true"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => goStep(s)}
                    aria-current={cur ? 'step' : undefined}
                    className={cn(
                      'relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-outline',
                      done ? 'bg-emerald' : cur ? 'bg-gold' : 'bg-surface-3',
                    )}
                    aria-label={`${STEP_LABEL[s]}${done ? ' (concluída)' : cur ? ' (atual)' : ''}`}
                  >
                    <PixelIcon name={done ? 'check' : cur ? 'play' : 'lock'} size={18} />
                  </button>
                  <span className={cn('mt-1 font-display text-xs font-bold', cur ? 'text-gold' : '')}>
                    {STEP_LABEL[s]}
                  </span>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="flex gap-2">
          {l.prevLessonId ? (
            <PixelLinkButton to={`/app/academia/aula/${l.prevLessonId}`} variant="secondary" icon="arrowleft">
              Aula Anterior
            </PixelLinkButton>
          ) : null}
          {current ? (
            <PixelButton icon="arrowright" loading={step.isPending || attempt.isPending} onClick={nextStep}>
              {current === 'avaliacao' ? 'Fazer Avaliação' : 'Próxima Etapa'}
            </PixelButton>
          ) : l.nextLessonId ? (
            <PixelLinkButton to={`/app/academia/aula/${l.nextLessonId}/plano`} icon="arrowright">
              Próxima Aula
            </PixelLinkButton>
          ) : (
            <PixelButton
              icon="trophy"
              onClick={() =>
                toast.push('success', 'Disciplina concluída! Revise os flashcards e treine na Arena.')
              }
            >
              Concluído
            </PixelButton>
          )}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        O cadeado indica etapa ainda não marcada como estudada — nenhum conteúdo fica bloqueado. Clique em uma
        etapa para ir até ela; “Próxima Etapa” registra seu progresso (+XP).
      </p>
      <ConfirmDialog
        open={restoreAsk !== null}
        title={`Restaurar a versão ${restoreAsk ?? ''}?`}
        confirmLabel="Restaurar"
        variant="primary"
        loading={restore.isPending}
        onCancel={() => setRestoreAsk(null)}
        onConfirm={() => restoreAsk !== null && restore.mutate(restoreAsk)}
        description={
          <p>
            O conteúdo volta para a versão escolhida. A versão atual continua salva e pode ser restaurada
            depois. Seu progresso nas etapas é mantido.
          </p>
        }
      />
      <ConfirmDialog
        open={!!confirmLevel}
        onCancel={() => {
          setConfirmLevel(null);
          setLevel(null);
        }}
        onConfirm={() => {
          const lv = confirmLevel!;
          setConfirmLevel(null);
          generate.mutate(lv);
        }}
        title={`Reescrever no nível ${confirmLevel ? LEVEL_LABEL[confirmLevel] : ''}?`}
        variant="ai"
        confirmLabel="Reescrever aula"
        description={
          <p>
            O Professor escreve uma nova versão desta aula no nível escolhido (leva de 30 s a 2 min). A versão
            atual fica salva em “Versões salvas” e pode ser restaurada sem custo. Seu progresso nas etapas é
            mantido.
          </p>
        }
      />
    </>
  );
}
