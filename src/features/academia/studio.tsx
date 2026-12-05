/**
 * Estúdio de estudo ativo (D023), inspirado em cadernos de estudo com IA: mapa mental, infográfico,
 * baralho de flashcards, checkpoints de recuperação, técnica Feynman, mnemônicos e conexões.
 * Tudo é renderizado a partir do conteúdo SALVO da aula (nenhuma chamada à IA nesta camada).
 */
import { useId, useMemo, useState } from 'react';
import type { LessonContent, MindMapNode } from '@shared/schemas/academia';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

// ---------------- Checkpoint (prática de recuperação) ----------------
export function Checkpoint({ question, answer, n }: { question: string; answer: string; n: number }) {
  const [open, setOpen] = useState(false);
  const [self, setSelf] = useState<'ok' | 'review' | null>(null);
  const id = useId();
  return (
    <aside
      className="checkpoint mb-5 border-2 border-dashed border-blue-dark bg-blue/15 p-3"
      aria-labelledby={id}
    >
      <p id={id} className="flex items-center gap-2 font-display font-bold text-blue-dark">
        <PixelIcon name="target" size={20} /> Pare e responda · checkpoint {n}
      </p>
      <p className="mt-1">{question}</p>
      <p className="mt-1 text-xs text-ink-soft">Responda de memória antes de abrir: lembrar é o que fixa.</p>
      {open ? (
        <div className="mt-2 border-l-4 border-emerald-dark bg-paper-soft p-2">
          <p className="text-sm">
            <b>Resposta:</b> {answer}
          </p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Como foi?">
            <button
              type="button"
              aria-pressed={self === 'ok'}
              onClick={() => setSelf('ok')}
              className={cn(
                'min-h-[36px] border-2 border-outline px-2 text-sm font-semibold',
                self === 'ok' ? 'bg-emerald' : 'bg-paper-soft',
              )}
            >
              Acertei
            </button>
            <button
              type="button"
              aria-pressed={self === 'review'}
              onClick={() => setSelf('review')}
              className={cn(
                'min-h-[36px] border-2 border-outline px-2 text-sm font-semibold',
                self === 'review' ? 'bg-gold' : 'bg-paper-soft',
              )}
            >
              Preciso reler
            </button>
          </div>
          {self === 'review' ? (
            <p className="mt-1 text-xs text-ink-soft">
              Releia a seção acima e tente explicar de novo, sem olhar.
            </p>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2 min-h-[40px] border-2 border-outline bg-paper-soft px-3 text-sm font-semibold hover:bg-gold/30"
        >
          Mostrar resposta
        </button>
      )}
    </aside>
  );
}

// ---------------- Desafio inicial ----------------
export function Hook({ text }: { text: string }) {
  return (
    <aside className="mb-3 flex gap-3 border-2 border-ruby-dark bg-ruby/10 p-3">
      <PixelIcon name="swords" size={32} className="shrink-0" />
      <div>
        <p className="font-display font-bold">Desafio inicial</p>
        <p>{text}</p>
        <p className="mt-1 text-xs text-ink-soft">
          Pense numa resposta antes de ler. Ao fim da aula, volte aqui e compare.
        </p>
      </div>
    </aside>
  );
}

// ---------------- Mapa mental ----------------
const BRANCH_COLORS = [
  'bg-gold',
  'bg-emerald',
  'bg-blue',
  'bg-violet',
  'bg-ruby',
  'bg-parchment-3',
  'bg-gold-light',
];

function toNodes(m: NonNullable<LessonContent['mindMap']>): MindMapNode {
  return {
    label: m.root,
    children: m.branches
      .filter((b) => b.label)
      .map((b) => ({
        label: b.label,
        children: (b.children ?? [])
          .filter((c) => c.label)
          .map((c) => ({
            label: c.label,
            children: (c.children ?? [])
              .filter((x) => x.label)
              .map((x) => ({ label: x.label, children: [] })),
          })),
      })),
  };
}

/** Árvore horizontal com conectores (desktop) que vira lista recolhível no celular. Acessível como árvore. */
export function MindMap({ map, title = 'Mapa mental' }: { map: MindMapNode; title?: string }) {
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const toggle = (i: number) =>
    setClosed((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  return (
    <figure className="mindmap" aria-label={title}>
      <figcaption className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-display text-lg font-bold">
          <PixelIcon name="map" size={22} /> {title}
        </span>
        <span className="flex gap-1 text-xs">
          <button type="button" className="underline" onClick={() => setClosed(new Set())}>
            Expandir tudo
          </button>
          ·
          <button
            type="button"
            className="underline"
            onClick={() => setClosed(new Set(map.children.map((_, i) => i)))}
          >
            Recolher
          </button>
        </span>
      </figcaption>
      <div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
        <div className="mx-auto flex shrink-0 items-center justify-center border-[3px] border-outline bg-night px-4 py-3 text-center font-display text-lg font-bold text-gold shadow-[3px_3px_0_var(--color-outline)] md:mx-0 md:max-w-[220px]">
          {map.label}
        </div>
        <ul
          role="tree"
          aria-label={map.label}
          className="mindmap-branches flex flex-1 flex-col gap-2 md:border-l-4 md:border-outline md:pl-4"
        >
          {map.children.map((b, i) => {
            const open = !closed.has(i);
            return (
              <li
                key={b.label + i}
                role="treeitem"
                aria-expanded={b.children.length ? open : undefined}
                className="relative"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-5 -left-4 hidden h-1 w-4 bg-outline md:block"
                />
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  className={cn(
                    'flex min-h-[40px] w-full items-center gap-2 border-2 border-outline px-2 py-1 text-left font-display font-bold text-ink',
                    BRANCH_COLORS[i % BRANCH_COLORS.length],
                  )}
                >
                  {b.children.length ? (
                    <PixelIcon name="arrowright" size={14} className={open ? 'rotate-90' : ''} />
                  ) : null}
                  {b.label}
                </button>
                {open && b.children.length ? (
                  <ul
                    role="group"
                    className="mt-1 ml-4 flex flex-wrap gap-1.5 border-l-2 border-dashed border-ink-soft pl-3"
                  >
                    {b.children.map((c, j) => (
                      <li
                        key={c.label + j}
                        role="treeitem"
                        className="border-2 border-parchment-3 bg-paper-soft px-2 py-1 text-sm"
                      >
                        <span className="font-semibold">{c.label}</span>
                        {c.children.length ? (
                          <ul role="group" className="mt-0.5 text-xs text-ink-soft">
                            {c.children.map((x, k) => (
                              <li key={x.label + k} role="treeitem">
                                • {x.label}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </figure>
  );
}

export function LessonMindMap({ m }: { m: NonNullable<LessonContent['mindMap']> }) {
  const nodes = useMemo(() => toNodes(m), [m]);
  return <MindMap map={nodes} />;
}

// ---------------- Infográfico ----------------
const KIND: Record<string, { icon: IconName; cls: string; label: string }> = {
  conceito: { icon: 'openbook', cls: 'border-blue-dark bg-blue/15', label: 'Conceito' },
  etapa: { icon: 'arrowright', cls: 'border-emerald-dark bg-emerald/15', label: 'Etapa' },
  numero: { icon: 'hourglass', cls: 'border-gold-dark bg-gold/25', label: 'Número da norma' },
  alerta: { icon: 'warning', cls: 'border-ruby-dark bg-ruby/15', label: 'Atenção' },
  comparacao: { icon: 'scales', cls: 'border-violet-dark bg-violet/15', label: 'Compare' },
  dica: { icon: 'star', cls: 'border-parchment-3 bg-paper-soft', label: 'Dica' },
};

export function Infographic({ g }: { g: NonNullable<LessonContent['infographic']> }) {
  const steps = g.blocks.filter((b) => b.kind === 'etapa');
  return (
    <figure
      className="infographic border-[3px] border-outline bg-paper-soft"
      aria-label={`Infográfico: ${g.title}`}
    >
      <figcaption className="bg-night p-3 text-parchment">
        <p className="font-display text-xl font-bold text-gold">{g.title}</p>
        {g.headline ? <p className="mt-0.5 text-sm">{g.headline}</p> : null}
      </figcaption>
      {steps.length >= 2 ? (
        <ol
          className="flex flex-wrap items-stretch gap-1 border-b-2 border-outline p-2"
          aria-label="Sequência"
        >
          {steps.map((b, i) => (
            <li key={b.title + i} className="flex flex-1 items-center gap-1">
              <span className="flex min-w-[120px] flex-1 flex-col border-2 border-emerald-dark bg-emerald/20 p-2">
                <span className="font-display text-xs font-bold text-emerald-dark">Passo {i + 1}</span>
                <span className="font-semibold">{b.title}</span>
                <span className="text-xs">{b.text}</span>
              </span>
              {i < steps.length - 1 ? <PixelIcon name="arrowright" size={16} className="shrink-0" /> : null}
            </li>
          ))}
        </ol>
      ) : null}
      <ul className="grid gap-2 p-2 sm:grid-cols-2 xl:grid-cols-3">
        {g.blocks
          .filter((b) => steps.length < 2 || b.kind !== 'etapa')
          .map((b, i) => {
            const k = KIND[b.kind] ?? KIND.conceito!;
            return (
              <li key={b.title + i} className={cn('flex gap-2 border-2 p-2', k.cls)}>
                <PixelIcon name={k.icon} size={26} className="shrink-0" />
                <div className="min-w-0">
                  <p className="text-[0.65rem] font-bold tracking-wide uppercase text-ink-soft">{k.label}</p>
                  {b.value ? <p className="font-display text-2xl leading-none font-bold">{b.value}</p> : null}
                  <p className="font-semibold">{b.title}</p>
                  <p className="text-sm">{b.text}</p>
                </div>
              </li>
            );
          })}
      </ul>
    </figure>
  );
}

// ---------------- Baralho de flashcards ----------------
export function FlashcardDeck({ cards }: { cards: Array<{ front: string; back: string }> }) {
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<number>>(new Set());
  if (!cards.length) return <p className="text-sm text-ink-soft">Esta aula ainda não tem flashcards.</p>;
  const idx = order[i] ?? 0;
  const card = cards[idx]!;
  const go = (d: number) => {
    setFlipped(false);
    setI((x) => (x + d + order.length) % order.length);
  };
  const shuffle = () => {
    const a = [...order];
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [a[k], a[j]] = [a[j]!, a[k]!];
    }
    setOrder(a);
    setI(0);
    setFlipped(false);
  };
  return (
    <div className="flex flex-col gap-2" aria-roledescription="baralho de flashcards">
      <div className="flex items-center justify-between text-sm">
        <span>
          Cartão {i + 1} de {order.length} · {known.size} marcados como sabidos
        </span>
        <button type="button" onClick={shuffle} className="flex min-h-[36px] items-center gap-1 underline">
          <PixelIcon name="cycle" size={14} /> Embaralhar
        </button>
      </div>
      <button
        type="button"
        onClick={() => setFlipped((f) => !f)}
        aria-pressed={flipped}
        aria-live="polite"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(1);
          if (e.key === 'ArrowLeft') go(-1);
        }}
        className={cn(
          'flashcard-face flex min-h-[180px] flex-col items-center justify-center border-[3px] border-outline p-4 text-center shadow-[4px_4px_0_var(--color-outline)]',
          flipped ? 'bg-emerald/25' : 'bg-paper-soft hover:bg-gold/15',
        )}
      >
        <span className="mb-2 font-display text-xs font-bold text-ink-soft">
          {flipped ? 'Resposta' : 'Pergunta'} · clique ou Enter para virar · ← → navegam
        </span>
        <span className="text-lg font-semibold">{flipped ? card.back : card.front}</span>
      </button>
      <div className="flex flex-wrap justify-between gap-2">
        <button
          type="button"
          onClick={() => go(-1)}
          className="min-h-[40px] border-2 border-outline bg-paper-soft px-3 font-semibold"
        >
          ← Anterior
        </button>
        <button
          type="button"
          aria-pressed={known.has(idx)}
          onClick={() =>
            setKnown((s) => {
              const n = new Set(s);
              if (n.has(idx)) n.delete(idx);
              else n.add(idx);
              return n;
            })
          }
          className={cn(
            'min-h-[40px] border-2 border-outline px-3 font-semibold',
            known.has(idx) ? 'bg-emerald' : 'bg-paper-soft',
          )}
        >
          {known.has(idx) ? '✓ Sei este' : 'Marcar como sabido'}
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          className="min-h-[40px] border-2 border-outline bg-paper-soft px-3 font-semibold"
        >
          Próximo →
        </button>
      </div>
      <p className="text-xs text-ink-soft">
        Esta prática é livre e não altera sua agenda. A repetição espaçada oficial fica em Revisões.
      </p>
    </div>
  );
}

// ---------------- Técnica Feynman ----------------
export function Feynman({ f }: { f: NonNullable<LessonContent['feynman']> }) {
  const [text, setText] = useState('');
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <section className="border-2 border-violet-dark bg-violet/10 p-3" aria-labelledby={id}>
      <p id={id} className="flex items-center gap-2 font-display text-lg font-bold">
        <PixelIcon name="wizard" size={22} /> Explique com suas palavras (técnica Feynman)
      </p>
      <p className="mt-1">{f.prompt}</p>
      <label className="mt-2 block text-sm font-semibold" htmlFor={`${id}-t`}>
        Sua explicação (fica só nesta tela)
      </label>
      <textarea
        id={`${id}-t`}
        className="pixel-input mt-1 min-h-[96px] w-full"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Explique como se ensinasse a um colega que nunca estudou o tema."
      />
      <button
        type="button"
        onClick={() => setShow(true)}
        disabled={text.trim().length < 20}
        className="mt-2 min-h-[40px] border-2 border-outline bg-paper-soft px-3 font-semibold disabled:opacity-50"
      >
        Comparar com a resposta-modelo
      </button>
      {text.trim().length < 20 && !show ? (
        <p className="mt-1 text-xs text-ink-soft">Escreva ao menos uma frase antes de comparar.</p>
      ) : null}
      {show ? (
        <div className="mt-2 border-l-4 border-emerald-dark bg-paper-soft p-2 text-sm">
          <b>Resposta-modelo:</b> {f.modelAnswer}
          <p className="mt-1 text-xs text-ink-soft">Onde sua explicação travou, está a lacuna a revisar.</p>
        </div>
      ) : null}
    </section>
  );
}

export function Mnemonics({ items }: { items: NonNullable<LessonContent['mnemonics']> }) {
  return (
    <section>
      <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
        <PixelIcon name="bulb" size={20} /> Mnemônicos
      </p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((m) => (
          <li key={m.name} className="border-2 border-gold-dark bg-gold/15 p-2">
            <p className="font-display text-xl font-bold">{m.name}</p>
            <p className="text-sm">{m.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Connections({ items }: { items: NonNullable<LessonContent['connections']> }) {
  return (
    <section>
      <p className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
        <PixelIcon name="map" size={20} /> Conexões com outros assuntos
      </p>
      <ul className="flex flex-col gap-1">
        {items.map((c) => (
          <li key={c.topic} className="border-l-4 border-blue-dark bg-paper-soft p-2 text-sm">
            <b>{c.topic}:</b> {c.note}
          </li>
        ))}
      </ul>
    </section>
  );
}
