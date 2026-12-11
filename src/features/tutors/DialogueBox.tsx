/**
 * Caixa de diálogo de RPG (D025): retrato, nome em fita, texto "datilografado" e menu de escolhas
 * navegável por setas/Enter. Opções: aprender (conversa com IA), duelo (questão de treino), dica (sem IA),
 * estúdio e sair. O gabarito do duelo nunca chega ao navegador antes da resposta.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { DuelDto, DuelResultDto, TutorDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { useMotionAllowed } from '@/lib/tutors';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { useToast } from '@/components/ui/Feedback';
import { cn } from '@/lib/cn';

type View =
  | { kind: 'menu'; text: string }
  | { kind: 'tip'; text: string }
  | { kind: 'loading' }
  | { kind: 'duel'; duel: DuelDto }
  | { kind: 'result'; duel: DuelDto; choice: number; result: DuelResultDto }
  | { kind: 'error'; text: string };

/** Texto que aparece letra a letra; Enter/Espaço/clique completa. Sem animação com movimento reduzido. */
function useTypewriter(text: string, enabled: boolean) {
  const [n, setN] = useState(enabled ? 0 : text.length);
  const [src, setSrc] = useState(text);
  if (src !== text) {
    setSrc(text);
    setN(enabled ? 0 : text.length);
  }
  useEffect(() => {
    if (n >= text.length) return;
    const id = window.setTimeout(() => setN((x) => Math.min(text.length, x + 2)), 18);
    return () => window.clearTimeout(id);
  }, [n, text]);
  return { shown: text.slice(0, n), done: n >= text.length, skip: () => setN(text.length) };
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function DialogueBox({
  tutor,
  subjectName,
  onClose,
  onLearn,
  onStudio,
}: {
  tutor: TutorDto;
  subjectName: string;
  onClose: () => void;
  onLearn: () => void;
  onStudio: () => void;
}) {
  const motion = useMotionAllowed();
  const toast = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<View>({ kind: 'menu', text: tutor.persona.greeting });
  const listRef = useRef<HTMLUListElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const text =
    view.kind === 'menu' || view.kind === 'tip' || view.kind === 'error'
      ? view.text
      : view.kind === 'loading'
        ? `${tutor.name} folheia os pergaminhos e prepara o desafio…`
        : view.kind === 'duel'
          ? (view.duel.provocation ?? `Um desafio de ${subjectName}!`)
          : view.result.reaction;
  const tw = useTypewriter(text, motion);

  const startDuel = useMutation({
    mutationFn: () => api<DuelDto>(`/api/tutors/${tutor.id}/duels`, { method: 'POST' }),
    onMutate: () => setView({ kind: 'loading' }),
    onSuccess: (duel) => setView({ kind: 'duel', duel }),
    onError: (e) => setView({ kind: 'error', text: errorMessage(e) }),
  });
  const answer = useMutation({
    mutationFn: (v: { duel: DuelDto; choice: number }) =>
      api<DuelResultDto>(`/api/tutors/duels/${v.duel.id}/answer`, { body: { choice: v.choice } }),
    onSuccess: (result, v) => {
      setView({ kind: 'result', duel: v.duel, choice: v.choice, result });
      if (result.reward.xp)
        toast.push(
          'success',
          `+${result.reward.xp} XP${result.reward.coins ? ` · +${result.reward.coins} moedas` : ''}`,
        );
      void qc.invalidateQueries({ queryKey: ['tutors'] });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  // Foco no menu sempre que a vista muda (teclado e leitor de tela).
  useEffect(() => {
    const first = listRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])');
    (first ?? boxRef.current)?.focus();
  }, [view.kind]);

  const tip = () => {
    const lines = tutor.persona.ambientLines;
    setView({
      kind: 'tip',
      text: lines[Math.floor(Math.random() * lines.length)] ?? tutor.persona.catchphrase,
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (!tw.done && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      tw.skip();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [
        ...(listRef.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') ?? []),
      ];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[next]!.focus();
    }
  };

  type Choice = { label: string; icon: IconName; onClick: () => void; disabled?: boolean; hint?: string };
  const back: Choice = {
    label: 'Voltar',
    icon: 'arrowleft',
    onClick: () => setView({ kind: 'menu', text: tutor.persona.catchphrase }),
  };
  const menu: Choice[] = [
    { label: 'Me ensina algo', icon: 'books', onClick: onLearn, hint: 'conversa com IA' },
    {
      label: 'Duelo de conhecimento',
      icon: 'swords',
      onClick: () => startDuel.mutate(),
      hint: '1 questão de treino',
    },
    { label: 'Uma dica rápida', icon: 'bulb', onClick: tip, hint: 'sem IA' },
    { label: 'Estúdio do Mestre', icon: 'gear', onClick: onStudio },
    { label: 'Até mais!', icon: 'door', onClick: onClose },
  ];
  const choices: Choice[] =
    view.kind === 'menu'
      ? menu
      : view.kind === 'tip' || view.kind === 'error'
        ? [menu[1]!, back]
        : view.kind === 'result'
          ? [
              { label: 'Outro duelo', icon: 'swords', onClick: () => startDuel.mutate() },
              { label: 'Me explica melhor', icon: 'books', onClick: onLearn },
              back,
            ]
          : [];

  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="false"
      aria-label={`Conversa com ${tutor.name}`}
      onKeyDown={onKeyDown}
      className="frame frame-gold-night max-h-[80vh] min-h-0 overflow-y-auto sm:max-h-full text-parchment shadow-[0_6px_0_var(--color-outline)] outline-none"
    >
      <div className="flex gap-3">
        <div className="hidden shrink-0 flex-col items-center sm:flex">
          <span className="flex h-[92px] w-[76px] items-end justify-center border-[3px] border-gold bg-[#2a2f4d]">
            <HeroSprite avatar={tutor.avatar} scale={2} />
          </span>
          <span className="mt-1 text-xs text-gold" aria-label={`Vínculo ${tutor.bond.level} de 5`}>
            {'♥'.repeat(tutor.bond.level)}
            <span className="text-muted">{'♡'.repeat(5 - tutor.bond.level)}</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-block bg-purple-deep px-2 font-display font-bold text-gold">
              {tutor.name} <span className="text-xs text-parchment/80">· {tutor.epithet}</span>
            </p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar diálogo"
              className="flex h-9 w-9 items-center justify-center hover:bg-surface-3"
            >
              <PixelIcon name="close" size={16} />
            </button>
          </div>
          <p
            className="mt-1 min-h-[2.8em] cursor-pointer text-base leading-snug"
            onClick={tw.skip}
            aria-live="polite"
          >
            <span className="sr-only">{text}</span>
            <span aria-hidden="true">
              {tw.shown}
              {!tw.done ? <span className="animate-pulse">▌</span> : null}
            </span>
          </p>

          {view.kind === 'duel' || view.kind === 'result' ? (
            <div className="mt-2 border-2 border-outline bg-paper-soft p-2 text-ink">
              <p className="text-xs font-bold text-violet-dark uppercase">Duelo · {view.duel.topic}</p>
              <p className="mt-1 whitespace-pre-wrap">{view.duel.statement}</p>
            </div>
          ) : null}

          {view.kind === 'loading' ? (
            <p className="mt-2 flex items-center gap-2 text-sm text-muted" role="status">
              <PixelIcon name="hourglass" size={18} className="anim-float" /> Preparando o desafio com a sua
              chave Gemini…
            </p>
          ) : null}

          {view.kind === 'duel' ? (
            <ul ref={listRef} className="mt-2 grid gap-1.5 sm:grid-cols-2" aria-label="Alternativas">
              {view.duel.options.map((o, i) => (
                <li key={i}>
                  <button
                    type="button"
                    disabled={answer.isPending}
                    onClick={() => answer.mutate({ duel: view.duel, choice: i })}
                    className="flex min-h-[44px] w-full items-start gap-2 border-2 border-outline bg-surface px-2 py-1.5 text-left hover:border-gold hover:text-gold focus-visible:border-gold disabled:opacity-60"
                  >
                    <span className="font-display font-bold text-gold">{LETTERS[i]}</span>
                    <span className="text-sm">{o}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {view.kind === 'result' ? (
            <>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2" aria-label="Correção">
                {view.duel.options.map((o, i) => (
                  <li
                    key={i}
                    className={cn(
                      'flex items-start gap-2 border-2 px-2 py-1.5 text-sm',
                      i === view.result.correctIndex
                        ? 'border-emerald bg-emerald-dark/40'
                        : i === view.choice
                          ? 'border-ruby bg-ruby-dark/40'
                          : 'border-outline bg-surface opacity-70',
                    )}
                  >
                    <span className="font-display font-bold">{LETTERS[i]}</span>
                    <span>
                      {o}
                      {i === view.result.correctIndex ? ' ✔' : i === view.choice ? ' ✘' : ''}
                    </span>
                  </li>
                ))}
              </ul>
              <p className={cn('mt-2 font-bold', view.result.correct ? 'text-emerald' : 'text-ruby')}>
                {view.result.correct ? 'Vitória no duelo!' : 'Desta vez o Mestre venceu.'}
              </p>
              <p className="mt-1 text-sm whitespace-pre-wrap">{view.result.explanation}</p>
            </>
          ) : null}

          {choices.length ? (
            <ul
              ref={view.kind === 'duel' ? undefined : listRef}
              className="mt-2 grid gap-1 sm:grid-cols-2"
              aria-label="Escolhas"
            >
              {choices.map((c) => (
                <li key={c.label}>
                  <button
                    type="button"
                    onClick={c.onClick}
                    disabled={c.disabled || startDuel.isPending}
                    title={c.hint}
                    className="group flex min-h-[40px] w-full items-center gap-2 px-2 text-left font-display font-bold hover:bg-surface-3 focus-visible:bg-surface-3 focus-visible:outline-none"
                  >
                    <span className="w-3 text-gold opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                      ▶
                    </span>
                    <PixelIcon name={c.icon} size={20} />
                    <span>{c.label}</span>
                    {c.hint ? <span className="sr-only">({c.hint})</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
