/**
 * Salão dos Mestres — sala em pixel art onde os Mestres passeiam e conversam entre si (D024).
 * - Sprites compostos pelo mesmo compositor do herói (camadas + contorno de 1 px).
 * - Movimento leve (tique de 140 ms), pausável (WCAG 2.2.2) e desligado com movimento reduzido.
 * - Cada Mestre é um botão acessível; as falas do salão são decorativas (aria-hidden) e pré-geradas.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { TutorDto } from '@shared/api';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/appearance';
import { useMotionAllowed } from '@/lib/tutors';
import wallTile from '@/assets/scenes/wall-tile.png';
import stoneTile from '@/assets/scenes/stone-tile.png';
import { bubbleVisible, hashSeed, initialAgents, seeded, stepAgents, type SimAgent } from './hallSim';

const TICK_MS = 140;

export function HallRoom({
  tutors,
  subjectOf,
  selectedId,
  onSelect,
}: {
  tutors: TutorDto[];
  /** Disciplina que o Mestre leciona neste concurso (rótulo acessível). */
  subjectOf: (tutorId: string) => string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const motion = useMotionAllowed();
  const [paused, setPaused] = useState(false);
  const theme = useTheme();
  // A página remonta o salão (key) quando a lista de Mestres muda: o estado nasce aqui, sem efeitos.
  const [rng] = useState(() => seeded(hashSeed(tutors.map((t) => t.id).join('|') || 'salao')));
  const [sim, setSim] = useState<{ tick: number; agents: SimAgent[] }>(() => ({
    tick: 0,
    agents: initialAgents(
      tutors.map((t) => ({ id: t.id, lines: t.persona.ambientLines })),
      rng,
    ),
  }));

  const running = motion && !paused && tutors.length > 0;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (document.hidden) return; // aba oculta: não gasta CPU
      setSim((s) => ({ tick: s.tick + 1, agents: stepAgents(s.agents, s.tick + 1, rng) }));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, rng]);
  const { tick, agents } = sim;

  // Largura do salão para escolher a escala dos sprites (inteira = nitidez).
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = width < 480 ? 1 : width < 900 ? 1.5 : 2;

  const byId = useMemo(() => new Map(tutors.map((t) => [t.id, t])), [tutors]);
  const pixel = theme === 'reino-legacy';
  const ordered = [...agents].sort((a, b) => a.y - b.y);

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={boxRef}
        className="relative aspect-[4/3] w-full overflow-hidden border-4 border-outline sm:aspect-[16/9]"
        style={{ imageRendering: pixel ? 'pixelated' : 'auto' }}
      >
        {/* Parede com estantes, janelas e estandartes (decoração). */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[24%]"
          style={
            pixel
              ? { backgroundImage: `url(${wallTile})`, backgroundSize: '64px 64px' }
              : { background: 'linear-gradient(#3a3430, #2a2522)' }
          }
        >
          <div className="absolute inset-x-0 bottom-0 h-2 bg-outline/70" />
          {[12, 50, 88].map((l) => (
            <div
              key={l}
              className="absolute top-[18%] h-[58%] w-[7%] -translate-x-1/2 border-4 border-outline bg-[#75A9DF]/70 shadow-[inset_0_-6px_0_#3f6fa8]"
              style={{ left: `${l}%` }}
            >
              <div className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 bg-outline" />
            </div>
          ))}
          {[31, 69].map((l) => (
            <div
              key={l}
              className="absolute top-[8%] h-[82%] w-[16%] -translate-x-1/2 border-4 border-outline bg-[#5c3a1a]"
              style={{ left: `${l}%` }}
            >
              {[0, 1, 2].map((r) => (
                <div key={r} className="flex h-1/3 items-end gap-[2px] border-b-4 border-[#3a2410] px-1">
                  {['#D96C68', '#75A9DF', '#E9B95E', '#65B987', '#A48CD9', '#F3E7C9'].map((c, k) => (
                    <span
                      key={k}
                      className="block w-[10%]"
                      style={{ background: c, height: `${60 + ((k * 13 + r * 7) % 35)}%` }}
                    />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
        {/* Piso de pedra, tapete e mesa central. */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-[24%] bottom-0"
          style={
            pixel
              ? { backgroundImage: `url(${stoneTile})`, backgroundSize: '48px 48px' }
              : { background: '#4a4038' }
          }
        >
          <div className="absolute top-[30%] left-1/2 h-[44%] w-[46%] -translate-x-1/2 border-4 border-[#9a6b25] bg-[#6b2f3a] shadow-[inset_0_0_0_6px_#8f3b48]" />
          <div className="absolute top-[45%] left-1/2 h-[12%] w-[22%] -translate-x-1/2 border-4 border-outline bg-[#8a5a2b] shadow-[0_6px_0_#3a2410]">
            <span className="absolute top-1 left-[20%] block h-2 w-3 bg-[#F3E7C9]" />
            <span className="absolute top-1 left-[60%] block h-3 w-2 bg-[#E9B95E]" />
          </div>
        </div>

        {/* Mestres. A área do piso é o sistema de coordenadas da simulação. */}
        <ul className="absolute inset-x-0 top-[24%] bottom-0" aria-label="Mestres no salão">
          {ordered.map((a) => {
            const t = byId.get(a.id);
            if (!t) return null;
            const showBubble = running && bubbleVisible(a, tick);
            const selected = selectedId === a.id;
            return (
              <li
                key={a.id}
                className="absolute"
                style={{
                  left: `${a.x}%`,
                  top: `${a.y}%`,
                  zIndex: Math.round(a.y) + (selected ? 200 : 10),
                  transform: 'translate(-50%, -100%)',
                  transition: running ? `left ${TICK_MS}ms linear, top ${TICK_MS}ms linear` : undefined,
                }}
              >
                {showBubble && a.bubble ? (
                  <p
                    aria-hidden="true"
                    className="absolute bottom-full left-1/2 mb-1 w-max max-w-[min(13rem,42vw)] -translate-x-1/2 border-2 border-outline bg-paper-soft px-2 py-1 text-[0.72rem] leading-snug text-ink shadow-[2px_2px_0_var(--color-outline)]"
                  >
                    {a.bubble.text}
                  </p>
                ) : null}
                <button
                  type="button"
                  onClick={() => onSelect(a.id)}
                  aria-pressed={selected}
                  aria-label={`${t.name}, ${t.epithet} — Mestre de ${subjectOf(t.id)}`}
                  className={cn(
                    'group flex flex-col items-center focus-visible:outline-4 focus-visible:outline-gold',
                  )}
                >
                  <span
                    className="block"
                    style={{
                      transform: `scaleX(${a.face}) translateY(${a.mode === 'walk' && a.step ? -2 : 0}px)`,
                    }}
                  >
                    <HeroSprite avatar={t.avatar} scale={scale} />
                  </span>
                  <span aria-hidden="true" className="-mt-1 block h-1.5 w-[70%] rounded-[50%] bg-black/35" />
                  <span
                    className={cn(
                      'mt-0.5 max-w-[9rem] truncate border-2 px-1 text-[0.68rem] font-bold leading-tight',
                      selected
                        ? 'border-gold bg-purple-deep text-gold'
                        : 'border-outline bg-night/85 text-parchment group-hover:text-gold',
                    )}
                  >
                    {t.name}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p className="flex items-center gap-1">
          <PixelIcon name="info" size={16} />
          {motion
            ? 'As conversas do salão são falas já salvas de cada Mestre: assistir não gasta tokens.'
            : 'Movimento reduzido ativo: os Mestres ficam parados. Clique em um para conversar.'}
        </p>
        {motion && tutors.length ? (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="flex min-h-[40px] items-center gap-1 border-2 border-outline bg-surface px-2 font-bold text-parchment hover:text-gold"
            aria-pressed={paused}
          >
            <PixelIcon name={paused ? 'play' : 'hourglass'} size={16} />
            {paused ? 'Retomar salão' : 'Pausar salão'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
