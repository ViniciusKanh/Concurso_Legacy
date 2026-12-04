import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { SkillsDto, SyllabusDto } from '@shared/api';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { oracleLink, useSyllabus } from '@/lib/syllabus';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import treeUrl from '@/assets/scenes/skill-tree.png';
import { cn } from '@/lib/cn';

type Subject = SyllabusDto['subjects'][number];
type Topic = Subject['topics'][number];

/** Camadas da árvore (de cima para baixo): raiz no topo, como no protótipo. Posições em % da ilustração. */
const LAYOUT: Array<Array<[number, number]>> = [
  [[50, 17]],
  [
    [24, 42],
    [50, 42],
    [76, 42],
  ],
  [
    [20, 66],
    [40, 66],
    [60, 66],
    [80, 66],
  ],
  [
    [14, 88],
    [32, 88],
    [50, 88],
    [68, 88],
    [86, 88],
  ],
];
const SLOTS = LAYOUT.flat();
const NODE_ICONS: IconName[] = [
  'books',
  'quill',
  'scroll',
  'target',
  'shield',
  'star',
  'eye',
  'swords',
  'hourglass',
  'cycle',
  'chest',
  'crystal',
  'atlas',
];

function subjectIcon(name: string): IconName {
  const n = name.toLowerCase();
  if (/portugu|reda|l[ií]ngua/.test(n)) return 'quill';
  if (/direito|legisla|constitu/.test(n)) return 'shield';
  if (/inform|tecnolog|dados|computa/.test(n)) return 'gear';
  if (/racioc|matem|estat|l[óo]gic/.test(n)) return 'target';
  if (/administra|gest/.test(n)) return 'temple';
  if (/contab|finan|econom|or[çc]ament/.test(n)) return 'coin';
  return 'books';
}

/** Requisitos reais de cada nível de maestria (ainda dependem de módulos futuros). */
const LEVELS: Array<{ level: number; title: string; rule: string }> = [
  { level: 1, title: 'Aprendiz', rule: 'Concluir a aula que ensina o tópico na Academia' },
  { level: 2, title: 'Praticante', rule: 'Acertar pelo menos 70% na avaliação dessa aula' },
  { level: 3, title: 'Mestre', rule: 'Revisar com sucesso (2+ vezes) ao menos 80% dos flashcards da aula' },
];
type Levels = SkillsDto['topics'];
const lv = (m: Levels | undefined, id: string) => m?.[id]?.level ?? 0;

function TreeView({
  subject,
  selected,
  onSelect,
  levels,
}: {
  subject: Subject;
  selected: number;
  onSelect: (i: number) => void;
  levels: Levels | undefined;
}) {
  const shown = subject.topics.slice(0, SLOTS.length);
  return (
    <div className="frame frame-gold relative overflow-hidden p-0">
      <div className="relative w-full" style={{ aspectRatio: '320 / 260' }}>
        <img
          src={treeUrl}
          alt=""
          aria-hidden="true"
          className="pixelated absolute inset-0 h-full w-full object-cover select-none"
          draggable={false}
        />
        {/* estandarte com o nome da trilha */}
        <p
          className="absolute top-2 left-1/2 z-20 max-w-[80%] -translate-x-1/2 truncate bg-parchment px-8 py-1 font-display text-lg font-bold text-ink shadow-[0_0_0_3px_var(--color-outline),4px_4px_0_3px_rgb(0_0_0_/_0.35)] sm:text-2xl"
          style={{ clipPath: 'polygon(0 0,100% 0,95% 50%,100% 100%,0 100%,5% 50%)' }}
        >
          {subject.name}
        </p>
        {/* ligações douradas entre camadas */}
        <svg
          className="absolute inset-0 z-10 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {shown.map((_, i) => {
            if (i === 0) return null;
            let layer = 0;
            let acc = 0;
            for (let l = 0; l < LAYOUT.length; l++) {
              if (i < acc + LAYOUT[l]!.length) {
                layer = l;
                break;
              }
              acc += LAYOUT[l]!.length;
            }
            const [x, y] = SLOTS[i]!;
            const prevLayer = LAYOUT[layer - 1]!;
            const parent = prevLayer.reduce(
              (best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best),
              prevLayer[0]!,
            );
            return (
              <polyline
                key={i}
                points={`${parent[0]},${parent[1] + 6} ${parent[0]},${(parent[1] + y) / 2} ${x},${(parent[1] + y) / 2} ${x},${y - 6}`}
                fill="none"
                stroke="#e9b95e"
                strokeWidth="0.6"
                opacity="0.85"
              />
            );
          })}
        </svg>
        <ol className="absolute inset-0 z-20" aria-label={`Tópicos de ${subject.name}`}>
          {shown.map((t, i) => {
            const [x, y] = SLOTS[i]!;
            const level = lv(levels, t.id);
            const available = level > 0 || !!levels?.[t.id]?.lessonId || i === 0;
            return (
              <li
                key={t.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(i)}
                  aria-pressed={selected === i}
                  aria-label={`${t.label} — nível ${level} de 3${available ? '' : ', sem aula ainda'}`}
                  title={t.label}
                  className={cn(
                    'relative flex h-12 w-12 flex-col items-center justify-center border-[3px] shadow-[3px_3px_0_var(--color-outline)] transition-transform hover:-translate-y-0.5 sm:h-14 sm:w-14',
                    level === 3
                      ? 'border-gold-light bg-gold-dark'
                      : level > 0
                        ? 'border-gold bg-emerald-dark'
                        : available
                          ? 'border-gold bg-violet-dark'
                          : 'border-surface-3 bg-[#3a3560]',
                    selected === i && 'scale-110 border-gold-light ring-4 ring-gold/50',
                  )}
                >
                  <PixelIcon
                    name={available ? NODE_ICONS[i % NODE_ICONS.length]! : 'lock'}
                    size={available ? 26 : 20}
                    className={available ? undefined : 'opacity-70'}
                  />
                  <span className="absolute -bottom-3 border-2 border-outline bg-night px-1 font-display text-[0.65rem] leading-tight text-parchment">
                    {level}/3
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {subject.topics.length > SLOTS.length ? (
        <p className="bg-night px-3 py-1.5 text-center text-xs text-muted">
          A árvore mostra os {SLOTS.length} primeiros tópicos; os {subject.topics.length - SLOTS.length}{' '}
          restantes aparecem no detalhe da trilha.
        </p>
      ) : null}
    </div>
  );
}

/** T66 — Árvore de Habilidades: trilhas = disciplinas do edital; nós = tópicos (maestria por atividades reais). */
export function SkillTreePage() {
  useDocumentTitle('Árvore de Habilidades');
  const q = useSyllabus();
  const sk = useQuery({ queryKey: ['skills'], queryFn: () => api<SkillsDto>('/api/skills') });
  const levels = sk.data?.topics;
  const [subjectIdx, setSubjectIdx] = useState(0);
  const [nodeIdx, setNodeIdx] = useState(0);
  const subjects = useMemo(() => q.data?.subjects ?? [], [q.data]);
  const subject = subjects[subjectIdx];
  const node: Topic | undefined = subject?.topics[nodeIdx];
  const totalTopics = useMemo(() => subjects.reduce((a, s) => a + s.topics.length, 0), [subjects]);
  const mastered = subjects.reduce((a, s) => a + s.topics.filter((t) => lv(levels, t.id) === 3).length, 0);
  const nodeLevel = node ? lv(levels, node.id) : 0;
  const nodeLesson = node ? (levels?.[node.id]?.lessonId ?? null) : null;

  return (
    <>
      <PageHeader
        icon="tree"
        title="Árvore de Habilidades"
        subtitle="Cada tópico do edital é uma habilidade: aprenda, pratique e domine."
        breadcrumb={[{ label: 'Meu Herói', to: '/app/heroi' }, { label: 'Árvore de Habilidades' }]}
      />
      {q.isLoading ? (
        <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_340px]">
          <Skeleton className="h-[520px]" />
          <Skeleton className="h-[520px]" />
          <Skeleton className="h-[520px]" />
        </div>
      ) : q.isError ? (
        <PixelPanel>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </PixelPanel>
      ) : !subject ? (
        <PixelPanel>
          <EmptyState
            icon="tree"
            title="A árvore ainda não brotou"
            description="As trilhas nascem do conteúdo programático do seu edital. Importe e aprove o edital (vigente ou anterior) no Arquivo Real."
            action={
              <PixelLinkButton to="/app/editais" icon="scroll">
                Ir ao Arquivo Real
              </PixelLinkButton>
            }
          />
        </PixelPanel>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_340px]">
            <ParchmentCard
              title="Trilhas de Conhecimento"
              icon="books"
              ribbon="ruby"
              className="order-2 xl:order-none"
            >
              <ul className="flex max-h-[560px] flex-col gap-1.5 overflow-y-auto pr-1">
                {subjects.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectIdx(i);
                        setNodeIdx(0);
                      }}
                      aria-pressed={i === subjectIdx}
                      className={cn(
                        'flex w-full items-center gap-2 border-2 p-2 text-left',
                        i === subjectIdx
                          ? 'border-gold-dark bg-[#fff1c9] shadow-[3px_3px_0_var(--color-outline)]'
                          : 'border-parchment-3 bg-paper-soft hover:border-gold-dark',
                      )}
                    >
                      <PixelIcon name={subjectIcon(s.name)} size={28} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-display font-bold">{s.name}</span>
                        <span className="flex items-center gap-2">
                          <span className="pixel-bar h-2.5 flex-1" aria-hidden="true">
                            <span
                              className="bg-emerald"
                              style={{
                                width: `${s.topics.length ? (s.topics.filter((t) => lv(levels, t.id) > 0).length / s.topics.length) * 100 : 0}%`,
                              }}
                            />
                          </span>
                          <span className="text-xs font-semibold">
                            {s.topics.filter((t) => lv(levels, t.id) > 0).length}/{s.topics.length}
                          </span>
                        </span>
                      </span>
                      <PixelIcon name="arrowright" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft p-2">
                <PixelIcon name="tree" size={32} />
                <div className="flex-1">
                  <p className="font-display text-sm font-bold">Progresso Geral da Árvore</p>
                  <p className="text-xs">
                    {mastered} / {totalTopics} habilidades dominadas (
                    {totalTopics ? Math.round((mastered / totalTopics) * 100) : 0}%)
                  </p>
                  <div className="pixel-bar mt-1 h-2.5" aria-hidden="true">
                    <span
                      className="bg-emerald"
                      style={{ width: `${totalTopics ? (mastered / totalTopics) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </ParchmentCard>

            <TreeView subject={subject} selected={nodeIdx} onSelect={setNodeIdx} levels={levels} />

            <ParchmentCard
              title="Detalhes da Habilidade"
              icon="star"
              ribbon="violet"
              className="order-3 xl:order-none"
            >
              {node ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center border-[3px] border-gold bg-violet-dark shadow-[3px_3px_0_var(--color-outline)]">
                      <PixelIcon name={NODE_ICONS[nodeIdx % NODE_ICONS.length]!} size={30} />
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-lg leading-tight font-bold">{node.label}</p>
                      <p className="text-sm text-ink-soft">
                        {subject.name} · Nível {nodeLevel} de 3{node.page ? ` · edital p. ${node.page}` : ''}
                      </p>
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 bg-ruby px-2 py-0.5 font-display font-bold text-parchment">
                      <PixelIcon name="swords" size={16} /> Como evoluir
                    </p>
                    <ul className="flex flex-col gap-1.5 text-sm">
                      {LEVELS.map((l) => (
                        <li key={l.level} className="flex items-start gap-2">
                          <span
                            className={cn(
                              'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border-2 border-outline',
                              nodeLevel >= l.level ? 'bg-emerald' : 'bg-parchment',
                            )}
                            aria-hidden="true"
                          >
                            {nodeLevel >= l.level ? <PixelIcon name="check" size={12} /> : null}
                          </span>
                          <span className="flex-1">
                            <strong>
                              Nível {l.level} · {l.title}:
                            </strong>{' '}
                            {l.rule}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-xs text-ink-soft">
                    A maestria sobe só com atividades reais — nada de pontos comprados ou bônus artificiais
                    nas notas.
                  </p>
                  <PixelLinkButton
                    to={oracleLink(
                      `Me ensine, do básico ao avançado e com exemplos de prova, o tópico do edital: "${node.label}" (${subject.name}).`,
                      subject.id,
                    )}
                    variant="ai"
                    icon="wizard"
                    full
                  >
                    Estudar com o Oráculo
                  </PixelLinkButton>
                  {nodeLesson ? (
                    <PixelLinkButton
                      to={
                        nodeLevel === 0
                          ? `/app/academia/aula/${nodeLesson}/plano`
                          : nodeLevel === 1
                            ? `/app/academia/aula/${nodeLesson}?aba=avaliacao`
                            : '/app/revisoes'
                      }
                      icon="star"
                      full
                    >
                      {nodeLevel === 0
                        ? 'Estudar a aula do tópico'
                        : nodeLevel === 1
                          ? 'Fazer a avaliação'
                          : nodeLevel === 2
                            ? 'Revisar os flashcards'
                            : 'Habilidade dominada!'}
                    </PixelLinkButton>
                  ) : (
                    <PixelLinkButton to={`/app/academia/${subject.id}`} icon="anvil" variant="secondary" full>
                      Estruturar o curso da disciplina
                    </PixelLinkButton>
                  )}
                </div>
              ) : (
                <p className="text-sm">Esta trilha não tem tópicos.</p>
              )}
              {subject.topics.length > SLOTS.length ? (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold">
                    Todos os {subject.topics.length} tópicos da trilha
                  </summary>
                  <ol className="mt-1 flex max-h-56 list-decimal flex-col gap-0.5 overflow-y-auto pl-6">
                    {subject.topics.map((t, i) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          className="text-left underline-offset-2 hover:underline"
                          onClick={() => setNodeIdx(i)}
                        >
                          {t.label}
                        </button>
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}
            </ParchmentCard>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="frame frame-sm frame-gold-night flex items-center gap-3">
              <PixelIcon name="star" size={28} />
              <p className="font-display text-lg font-bold text-parchment">
                Habilidades dominadas: <span className="text-gold">{mastered}</span>
              </p>
              <span className="text-xs text-muted">(nível 3 de maestria)</span>
            </div>
            <PixelLinkButton to="/app/editais" variant="secondary" icon="scroll">
              Programa no Arquivo Real
            </PixelLinkButton>
            <Link to="/app/planejador" className="pixel-btn pixel-btn-ai">
              <PixelIcon name="calendar" size={20} /> Planejar estudos
            </Link>
          </div>
        </>
      )}
    </>
  );
}
