/**
 * Salão dos Mestres — modo jogo (D025). O jogador controla o próprio herói (setas/WASD, clique ou toque),
 * chega perto de um Mestre e fala com ele (E, Enter ou o botão "Falar"). Os Mestres passeiam, conversam
 * entre si com falas já salvas (sem tokens), param e se viram quando o herói se aproxima.
 * Acessível: os Mestres são botões; tudo também está na lista de disciplinas abaixo do salão.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { AvatarConfig } from '@shared/domain/avatar';
import type { TutorDto } from '@shared/api';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/appearance';
import { useMotionAllowed } from '@/lib/tutors';
import wallTile from '@/assets/scenes/wall-tile.png';
import stoneTile from '@/assets/scenes/stone-tile.png';
import {
  bubbleVisible,
  distance,
  FLOOR,
  hashSeed,
  initialAgents,
  movePlayer,
  nearestAgent,
  seeded,
  stepAgents,
  TALK_RANGE,
  type SimAgent,
} from './hallSim';

const TICK_MS = 140;
const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
};

/** Ref sempre com o valor mais recente (lido pelos laços de animação, fora do render). */
function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

interface Player {
  x: number;
  y: number;
  face: 1 | -1;
  frame: 0 | 1 | 2;
  moving: boolean;
}

export function HallRoom({
  tutors,
  hero,
  heroName,
  subjectOf,
  engagedId,
  onTalk,
  dialog,
}: {
  tutors: TutorDto[];
  hero: AvatarConfig | null;
  heroName: string;
  subjectOf: (tutorId: string) => string;
  /** Mestre em diálogo (o salão para o herói e o Mestre). */
  engagedId: string | null;
  onTalk: (id: string) => void;
  /** Caixa de diálogo renderizada por cima do salão (abaixo dele no celular). */
  dialog: ReactNode;
}) {
  const motion = useMotionAllowed();
  const theme = useTheme();
  const [paused, setPaused] = useState(false);
  // A página remonta o salão (key) quando a lista muda: o estado nasce aqui, sem efeitos.
  const [rng] = useState(() => seeded(hashSeed(tutors.map((t) => t.id).join('|') || 'salao')));
  const [sim, setSim] = useState<{ tick: number; agents: SimAgent[] }>(() => ({
    tick: 0,
    agents: initialAgents(
      tutors.map((t) => ({ id: t.id, lines: t.persona.ambientLines })),
      rng,
    ),
  }));
  const [player, setPlayer] = useState<Player>({ x: 50, y: 88, face: 1, frame: 0, moving: false });
  const playerRef = useLatest(player);

  // Tamanho do piso em px (velocidade e alcance iguais em qualquer tela).
  const floorRef = useRef<HTMLDivElement>(null);
  const [floor, setFloor] = useState({ w: 800, h: 340 });
  useEffect(() => {
    const el = floorRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setFloor({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const aspect = floor.h / Math.max(1, floor.w);
  const scale = floor.w < 480 ? 1 : floor.w < 900 ? 1.5 : 2;

  const engagedRef = useLatest(engagedId);
  const aspectRef = useLatest(aspect);

  // NPCs: tique lento (pausável; parado com movimento reduzido).
  const npcRunning = motion && !paused && tutors.length > 0;
  useEffect(() => {
    if (!npcRunning) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const p = playerRef.current;
      setSim((s) => ({
        tick: s.tick + 1,
        agents: stepAgents(
          s.agents,
          s.tick + 1,
          rng,
          { x: p.x, y: p.y, engagedId: engagedRef.current },
          aspectRef.current,
        ),
      }));
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [npcRunning, rng, playerRef, engagedRef, aspectRef]);

  // Herói: teclas pressionadas + destino de clique, num laço de animação.
  const pressed = useRef(new Set<string>());
  const target = useRef<{ x: number; y: number; talkTo: string | null } | null>(null);
  const agentsRef = useLatest(sim.agents);
  const floorSize = useLatest(floor);
  const onTalkRef = useLatest(onTalk);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      raf = requestAnimationFrame(loop);
      if (engagedRef.current) return;
      let dx = 0;
      let dy = 0;
      for (const k of pressed.current) {
        const v = KEYS[k];
        if (v) {
          dx += v[0];
          dy += v[1];
        }
      }
      const p = playerRef.current;
      if (dx || dy) target.current = null;
      else if (target.current) {
        const t = target.current;
        const d = distance(p.x, p.y, t.x, t.y, aspectRef.current);
        const talkAgent = t.talkTo ? agentsRef.current.find((a) => a.id === t.talkTo) : null;
        if (
          talkAgent &&
          distance(p.x, p.y, talkAgent.x, talkAgent.y, aspectRef.current) <= TALK_RANGE * 0.8
        ) {
          target.current = null;
          onTalkRef.current(talkAgent.id);
        } else if (d < 0.8) target.current = null;
        else {
          dx = t.x - p.x;
          dy = (t.y - p.y) * aspectRef.current;
        }
      }
      if (!dx && !dy) {
        if (p.moving) setPlayer({ ...p, moving: false, frame: 0 });
        return;
      }
      const np = movePlayer(p, { dx, dy }, dt, floorSize.current);
      acc += dt;
      const frame = (acc % 360 < 180 ? 1 : 2) as 1 | 2;
      setPlayer({ ...np, face: dx > 0.01 ? 1 : dx < -0.01 ? -1 : p.face, frame, moving: true });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playerRef, engagedRef, aspectRef, agentsRef, floorSize, onTalkRef]);

  const near = useMemo(
    () => (engagedId ? null : nearestAgent(sim.agents, player, aspect)),
    [sim.agents, player, aspect, engagedId],
  );

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (KEYS[k]) {
        e.preventDefault();
        pressed.current.add(k);
      } else if ((k === 'e' || k === 'Enter' || k === ' ') && near && e.target === e.currentTarget) {
        e.preventDefault();
        onTalk(near.id);
      }
    },
    [near, onTalk],
  );
  const onKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    pressed.current.delete(k);
  };

  const goTo = (clientX: number, clientY: number, talkTo: string | null = null) => {
    const r = floorRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((clientX - r.left) / r.width) * 100;
    const y = ((clientY - r.top) / r.height) * 100;
    target.current = {
      x: Math.min(FLOOR.maxX, Math.max(FLOOR.minX, x)),
      y: Math.min(FLOOR.maxY, Math.max(FLOOR.minY, y)),
      talkTo,
    };
  };

  const byId = useMemo(() => new Map(tutors.map((t) => [t.id, t])), [tutors]);
  const pixel = theme === 'reino-legacy';
  const { tick, agents } = sim;
  type Drawable = { kind: 'npc'; a: SimAgent } | { kind: 'hero' };
  const drawables: Drawable[] = [
    ...agents.map((a) => ({ kind: 'npc' as const, a })),
    { kind: 'hero' as const },
  ].sort((p, q) => (p.kind === 'npc' ? p.a.y : player.y) - (q.kind === 'npc' ? q.a.y : player.y));
  const nearTutor = near ? byId.get(near.id) : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <div
          tabIndex={0}
          role="group"
          aria-roledescription="salão jogável"
          aria-label={`Salão dos Mestres. Use as setas ou W A S D para andar com ${heroName} e E para falar com o Mestre mais próximo.`}
          aria-describedby="hall-hint"
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onBlur={() => pressed.current.clear()}
          className="relative aspect-[4/3] w-full overflow-hidden border-4 border-outline outline-none focus-visible:border-gold sm:aspect-[16/9]"
          style={{ imageRendering: pixel ? 'pixelated' : 'auto' }}
        >
          <RoomDecor pixel={pixel} />
          {/* Piso: sistema de coordenadas da simulação. Clique/toque leva o herói até lá. */}
          <div
            ref={floorRef}
            className="absolute inset-x-0 top-[24%] bottom-0 cursor-pointer"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) goTo(e.clientX, e.clientY);
            }}
          >
            <ul className="contents" aria-label="Mestres no salão">
              {drawables.map((d) => {
                if (d.kind === 'hero')
                  return (
                    <li
                      key="hero"
                      aria-hidden="true"
                      className="pointer-events-none absolute"
                      style={{
                        left: `${player.x}%`,
                        top: `${player.y}%`,
                        zIndex: Math.round(player.y) + 10,
                        transform: 'translate(-50%, -100%)',
                      }}
                    >
                      <span className="block" style={{ transform: `scaleX(${player.face})` }}>
                        <HeroSprite avatar={hero} scale={scale} frame={motion ? player.frame : 0} />
                      </span>
                      <span className="-mt-1 mx-auto block h-1.5 w-[70%] rounded-[50%] bg-black/35" />
                      <span className="mx-auto mt-0.5 block w-max max-w-[9rem] truncate border-2 border-gold bg-blue-dark px-1 text-[0.68rem] font-bold text-gold">
                        {heroName}
                      </span>
                    </li>
                  );
                const a = d.a;
                const t = byId.get(a.id);
                if (!t) return null;
                const isNear = near?.id === a.id;
                const engaged = engagedId === a.id;
                const showBubble = npcRunning && !engaged && bubbleVisible(a, tick);
                return (
                  <li
                    key={a.id}
                    className="absolute"
                    style={{
                      left: `${a.x}%`,
                      top: `${a.y}%`,
                      zIndex: Math.round(a.y) + (engaged ? 200 : 10),
                      transform: 'translate(-50%, -100%)',
                      transition: npcRunning
                        ? `left ${TICK_MS}ms linear, top ${TICK_MS}ms linear`
                        : undefined,
                    }}
                  >
                    {isNear || engaged ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 animate-bounce border-2 border-outline bg-gold px-1 font-display text-sm font-bold text-ink"
                      >
                        {engaged ? '…' : '!'}
                      </span>
                    ) : showBubble && a.bubble ? (
                      <p
                        aria-hidden="true"
                        className="absolute bottom-full left-1/2 mb-1 w-max max-w-[min(13rem,42vw)] -translate-x-1/2 border-2 border-outline bg-paper-soft px-2 py-1 text-[0.72rem] leading-snug text-ink shadow-[2px_2px_0_var(--color-outline)]"
                      >
                        {a.bubble.text}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const p = playerRef.current;
                        if (distance(p.x, p.y, a.x, a.y, aspect) <= TALK_RANGE) onTalk(a.id);
                        else {
                          const side = p.x < a.x ? -6 : 6;
                          target.current = { x: a.x + side, y: a.y, talkTo: a.id };
                        }
                      }}
                      aria-label={`${t.name}, ${t.epithet} — Mestre de ${subjectOf(t.id)}. Vínculo ${t.bond.level} de 5. Ir falar.`}
                      className="group flex flex-col items-center focus-visible:outline-4 focus-visible:outline-gold"
                    >
                      <span className="block" style={{ transform: `scaleX(${a.face})` }}>
                        <HeroSprite
                          avatar={t.avatar}
                          scale={scale}
                          frame={a.mode === 'walk' ? ((a.step ? 1 : 2) as 1 | 2) : 0}
                        />
                      </span>
                      <span
                        aria-hidden="true"
                        className="-mt-1 block h-1.5 w-[70%] rounded-[50%] bg-black/35"
                      />
                      <span
                        className={cn(
                          'mt-0.5 max-w-[9rem] truncate border-2 px-1 text-[0.68rem] leading-tight font-bold',
                          engaged || isNear
                            ? 'border-gold bg-purple-deep text-gold'
                            : 'border-outline bg-night/85 text-parchment group-hover:text-gold',
                        )}
                      >
                        {t.name}
                        {t.bond.level ? ` ${'♥'.repeat(t.bond.level)}` : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        {dialog ? (
          <div className="relative z-[400] mt-2 flex flex-col sm:absolute sm:inset-x-3 sm:bottom-3 sm:mt-0 sm:max-h-[calc(100%-1.5rem)]">
            {dialog}
          </div>
        ) : nearTutor ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[300] flex justify-center">
            <button
              type="button"
              onClick={() => onTalk(nearTutor.id)}
              className="pointer-events-auto flex min-h-[44px] items-center gap-2 border-[3px] border-outline bg-gold px-3 font-display font-bold text-ink shadow-[0_4px_0_var(--color-outline)]"
            >
              <kbd className="border-2 border-outline bg-parchment px-1 text-xs">E</kbd> Falar com{' '}
              {nearTutor.name}
            </button>
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <p id="hall-hint" className="flex items-start gap-1">
          <PixelIcon name="info" size={16} className="shrink-0" />
          <span>
            <span className="hidden sm:inline">
              Clique no salão e use <kbd className="font-bold text-parchment">setas/WASD</kbd> para andar e{' '}
              <kbd className="font-bold text-parchment">E</kbd> para falar — ou clique onde quer ir.{' '}
            </span>
            <span className="sm:hidden">Toque onde quer ir ou num Mestre para falar com ele. </span>
            Assistir ao salão não gasta tokens.
          </span>
        </p>
        {motion && tutors.length ? (
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="flex min-h-[40px] items-center gap-1 border-2 border-outline bg-surface px-2 font-bold text-parchment hover:text-gold"
            aria-pressed={paused}
          >
            <PixelIcon name={paused ? 'play' : 'hourglass'} size={16} />
            {paused ? 'Mestres andando' : 'Parar os Mestres'}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Parede (janelas, estantes) e piso (tapete, mesa). Puramente decorativo. */
function RoomDecor({ pixel }: { pixel: boolean }) {
  return (
    <>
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
        {[21, 79].map((l) => (
          <div key={l} className="absolute top-[30%] -translate-x-1/2" style={{ left: `${l}%` }}>
            <div className="anim-flicker mx-auto h-3 w-2 bg-[#ffcf5a] shadow-[0_0_10px_#ffb030]" />
            <div className="mx-auto h-4 w-1.5 bg-[#5c3a1a]" />
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[24%] bottom-0"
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
    </>
  );
}
