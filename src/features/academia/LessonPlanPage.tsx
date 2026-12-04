import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { LessonDto } from '@shared/api';
import type { LessonLevel, PlanItem } from '@shared/schemas/academia';
import { LevelPicker } from './LevelPicker';
import { api, errorMessage } from '@/lib/api';
import { akeys, useAction, useLesson } from '@/lib/academia';
import { useQueryClient } from '@tanstack/react-query';
import { useDashboard } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { AiWorking, Banner, pct, subjectIcon } from './kit';

const PLAN_ICON: Record<PlanItem['kind'], IconName> = {
  introducao: 'scroll',
  teoria: 'openbook',
  exemplos: 'scales',
  video: 'play',
  exercicios: 'quill',
  avaliacao: 'trophy',
};

export function lessonNumber(l: Pick<LessonDto, 'moduleIndex' | 'lessonIndex'>) {
  return String(l.lessonIndex + 1).padStart(2, '0');
}

/** T52 — Plano de Aula: objetivos, roteiro, pré-requisitos, materiais e recompensas reais. */
export function LessonPlanPage() {
  const { lessonId = '' } = useParams();
  const q = useLesson(lessonId);
  const dash = useDashboard();
  const nav = useNavigate();
  const qc = useQueryClient();
  useDocumentTitle(q.data ? `Plano — ${q.data.title}` : 'Plano de Aula');
  const [level, setLevel] = useState<LessonLevel | null>(null);
  const generate = useAction(
    (lv: LessonLevel) => api<LessonDto>(`/api/lessons/${lessonId}/generate`, { body: { level: lv } }),
    {
      failure: (l) => (l.status !== 'ready' ? (l.error ?? 'Falha ao gerar a aula.') : null),
      onDone: (l) => {
        // A aula recém-escrita entra no cache antes de abrir (evita exibir a versão "ainda não escrita").
        qc.setQueryData(akeys.lesson(lessonId), l);
        if (l.status === 'ready') nav(`/app/academia/aula/${lessonId}`);
      },
    },
  );

  if (q.isLoading) return <Skeleton className="h-[560px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const l = q.data;
  const mod = l.modules.find((m) => m.id === l.moduleId)!;
  const materials: Array<{ icon: IconName; label: string; to?: string; note: string }> = [
    {
      icon: 'pdf',
      label: 'Resumo da aula',
      to: `/app/academia/aula/${l.id}?aba=resumo`,
      note: l.content ? 'imprimível' : 'após gerar',
    },
    { icon: 'cycle', label: `Flashcards (${l.flashcards})`, to: '/app/revisoes', note: 'revisão espaçada' },
    {
      icon: 'swords',
      label: `Lista de Questões (${l.quizQuestions})`,
      to: l.quizQuestions ? `/app/academia/aula/${l.id}?aba=avaliacao` : undefined,
      note: l.quizStatus === 'ready' ? 'avaliação' : 'gerada com a aula',
    },
    {
      icon: 'play',
      label: `Videoaulas (${l.videos.length})`,
      to: `/app/academia/aula/${l.id}`,
      note: 'YouTube',
    },
    {
      icon: 'scales',
      label: `Referências (${l.content?.references.length ?? 0})`,
      to: `/app/academia/aula/${l.id}?aba=resumo`,
      note: 'leis e doutrina',
    },
  ];

  return (
    <>
      <nav
        aria-label="Trilha"
        className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-2 font-display text-lg font-bold text-parchment"
      >
        <PixelIcon name="cap" size={30} />
        <Link to="/app/academia" className="text-gold hover:underline">
          Academia Legacy
        </Link>
        <span>›</span>
        <Link to={`/app/academia/${l.subjectId}`} className="hover:underline">
          {l.subjectName}
        </Link>
        <span>›</span>
        <span className="truncate">{mod.title}</span>
      </nav>

      <section className="frame frame-parchment mb-3 flex flex-col gap-3 md:flex-row md:items-center">
        <PixelIcon name="scroll" size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-bold">Plano de Aula</h1>
          <p className="font-display text-lg font-bold text-ink-soft">
            Aula {lessonNumber(l)} — {l.title}
          </p>
        </div>
        <div className="hidden items-end gap-1 lg:flex" aria-hidden="true">
          <PixelIcon name="books" size={48} />
          <PixelIcon name="openbook" size={40} />
          <PixelIcon name="books" size={36} />
        </div>
        <div className="frame frame-sm frame-gold-night w-full text-parchment md:w-72">
          <p className="flex items-center justify-between gap-2 font-display font-bold">
            <PixelIcon name="openbook" size={24} /> Progresso da Disciplina{' '}
            <span className="text-gold">{pct(l.subjectProgress)}</span>
          </p>
          <span className="pixel-bar mt-1 block h-3" aria-hidden="true">
            <span className="bg-emerald" style={{ width: `${l.subjectProgress * 100}%` }} />
          </span>
        </div>
      </section>

      <div className="grid gap-3 xl:grid-cols-[280px_minmax(0,1fr)_300px]">
        <aside className="frame frame-gold-night self-start text-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
            <PixelIcon name="castle" size={26} /> Módulo:{' '}
            {mod.title.replace(/^m[óo]dulo\s*\d+\s*[–—-]\s*/i, '')}
          </h2>
          <ol className="flex flex-col gap-1">
            {mod.lessons.map((x, i) => (
              <li key={x.id}>
                <Link
                  to={`/app/academia/aula/${x.id}/plano`}
                  aria-current={x.current ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2 border-2 px-2 py-1.5 text-sm',
                    x.current
                      ? 'border-outline bg-gold font-bold text-ink'
                      : 'border-surface-3 bg-surface-2 hover:border-gold-dark',
                  )}
                >
                  <PixelIcon name={x.done ? 'check' : x.current ? 'play' : 'scroll'} size={20} />
                  <span className="font-display">{String(i + 1).padStart(2, '0')}.</span>
                  <span className="min-w-0 flex-1 truncate">{x.title}</span>
                </Link>
              </li>
            ))}
          </ol>
          <div className="mt-3 border-2 border-gold-dark bg-surface p-2">
            <p className="flex justify-between font-display text-sm font-bold">
              <span className="flex items-center gap-1">
                <PixelIcon name="castle" size={18} /> Progresso do Módulo
              </span>
              <span>{pct(l.moduleProgress)}</span>
            </p>
            <span className="pixel-bar mt-1 block h-3" aria-hidden="true">
              <span className="bg-emerald" style={{ width: `${l.moduleProgress * 100}%` }} />
            </span>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-3">
          <section className="frame frame-parchment relative flex gap-3">
            <div className="min-w-0 flex-1">
              <Banner icon="target" tone="bg-ruby-dark" className="mb-2">
                Objetivos da Aula
              </Banner>
              <ul className="flex flex-col gap-1">
                {l.objectives.map((o) => (
                  <li key={o} className="flex gap-2 font-semibold">
                    <PixelIcon name="check" size={20} className="shrink-0" /> {o}
                  </li>
                ))}
              </ul>
              {l.topics.length ? (
                <p className="mt-2 text-xs text-ink-soft">Tópicos do edital: {l.topics.join(' · ')}</p>
              ) : null}
            </div>
            <HeroSprite
              avatar={dash.data?.hero.avatar}
              scale={3}
              className="hidden shrink-0 self-end sm:block"
            />
          </section>

          <section className="frame frame-parchment">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <Banner icon="openbook" tone="bg-blue-dark">
                Roteiro da Aula
              </Banner>
              <span className="flex items-center gap-1 font-display font-bold">
                <PixelIcon name="hourglass" size={20} /> Duração estimada: {l.durationMin} minutos
              </span>
            </div>
            <ol className="flex flex-col divide-y-2 divide-parchment-3">
              {l.plan.map((p, i) => (
                <li key={`${p.kind}-${i}`} className="flex items-center gap-3 py-1.5">
                  <PixelIcon name={PLAN_ICON[p.kind]} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold">{p.title}</p>
                    {p.description ? <p className="text-xs text-ink-soft">{p.description}</p> : null}
                  </div>
                  <span className="flex shrink-0 items-center gap-1 border-2 border-parchment-3 bg-paper-soft px-2 py-0.5 font-display text-sm font-bold">
                    <PixelIcon name="hourglass" size={16} /> {p.minutes} min
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="flex flex-col gap-3 self-start">
          <section className="frame frame-violet text-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold text-gold">
              <PixelIcon name="chest" size={28} /> Recompensas da Aula
            </h2>
            <ul className="space-y-1">
              <li className="flex items-center gap-2">
                <PixelIcon name="star" size={22} />{' '}
                <b className="font-display text-lg text-gold-light">+{l.rewards.lesson.xp} XP</b> ao concluir
              </li>
              <li className="flex items-center gap-2">
                <PixelIcon name="coin" size={22} />{' '}
                <b className="font-display text-lg text-gold-light">+{l.rewards.lesson.coins}</b> Moedas
                Legacy
              </li>
              <li className="flex items-center gap-2">
                <PixelIcon name="crystal" size={22} />{' '}
                <b className="font-display text-lg text-gold-light">+{l.rewards.assessment.crystals}</b>{' '}
                Cristal com ≥ 80% na avaliação
              </li>
              <li className="text-xs text-muted">
                Avaliação: até +{l.rewards.assessment.xp} XP (10 por acerto + bônus).
              </li>
            </ul>
          </section>
          <section className="frame frame-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
              <PixelIcon name="books" size={24} /> Pré-requisitos
            </h2>
            {l.prerequisites.length === 0 ? (
              <p className="text-sm text-ink-soft">Nenhum — boa aula para começar.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {l.prerequisites.map((p) => {
                  const linked = l.prerequisiteLessons.find((x) =>
                    x.title.toLowerCase().includes(p.toLowerCase().slice(0, 12)),
                  );
                  return (
                    <li key={p} className="flex items-center gap-2">
                      <PixelIcon name={linked?.done ? 'check' : 'info'} size={18} />
                      {linked ? (
                        <Link to={`/app/academia/aula/${linked.id}/plano`} className="underline">
                          {p}
                        </Link>
                      ) : (
                        p
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="frame frame-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
              <PixelIcon name="scroll" size={24} /> Materiais da Aula
            </h2>
            <ul className="divide-y-2 divide-parchment-3 text-sm">
              {materials.map((m) => (
                <li key={m.label} className="flex items-center gap-2 py-1">
                  <PixelIcon name={m.icon} size={22} />
                  {m.to && l.content ? (
                    <Link to={m.to} className="min-w-0 flex-1 truncate font-semibold hover:underline">
                      {m.label}
                    </Link>
                  ) : (
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-soft">{m.label}</span>
                  )}
                  <span className="text-xs text-ink-soft">{m.note}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
        <section className="frame frame-gold-night flex items-center gap-3 text-parchment">
          <PixelIcon name="target" size={48} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-bold text-gold">Desafio da Aula</p>
            <p className="text-sm">
              Acerte pelo menos 80% da avaliação e conquiste +1 cristal
              {l.bestAttempt && l.bestAttempt.scorePct >= 0.8
                ? ' — desafio cumprido!'
                : ' e a insígnia Mestre dos Elementos!'}
            </p>
          </div>
          <PixelIcon name="trophy" size={44} className="hidden sm:block" />
          <PixelIcon name="chest" size={44} className="hidden sm:block" />
        </section>
        {generate.isPending || l.status === 'generating' ? (
          <AiWorking
            className="lg:col-span-2"
            title="O Professor está escrevendo a aula"
            detail="Teoria completa, exemplos, exercícios guiados, resumo e flashcards."
          />
        ) : (
          <>
            {l.status === 'ready' ? (
              <PixelLinkButton to={`/app/academia/aula/${l.id}`} size="lg" icon="play">
                {l.completedAt ? 'Rever Aula' : l.steps.length ? 'Continuar Aula' : 'Iniciar Aula'}
              </PixelLinkButton>
            ) : (
              <PixelButton
                size="lg"
                icon="play"
                onClick={() => generate.mutate(level ?? l.suggestedLevel.level)}
              >
                {l.status === 'failed' ? 'Gerar aula novamente' : 'Iniciar Aula'}
              </PixelButton>
            )}
            <PixelLinkButton to={`/app/academia/${l.subjectId}`} variant="secondary" size="lg" icon="menu">
              Aulas da Disciplina
            </PixelLinkButton>
          </>
        )}
      </div>
      {l.status !== 'ready' && !generate.isPending ? (
        <div className="frame frame-sm frame-gold-night mt-3">
          <LevelPicker
            value={level ?? l.suggestedLevel.level}
            suggested={l.suggestedLevel.level}
            reason={l.suggestedLevel.reason}
            onChange={setLevel}
          />
        </div>
      ) : null}
      {l.status === 'failed' && l.error ? <p className="mt-2 text-sm text-ruby">{l.error}</p> : null}
      {l.status === 'planned' && !generate.isPending ? (
        <p className="mt-2 flex items-center gap-2 text-sm text-muted">
          <PixelIcon name={subjectIcon(l.subjectName)} size={18} /> Ao iniciar, o Professor (Gemini) escreve a
          aula completa — leva de 30 s a 2 min na primeira vez.
        </p>
      ) : null}
    </>
  );
}
