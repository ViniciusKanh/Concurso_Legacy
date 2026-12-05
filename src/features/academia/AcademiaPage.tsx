import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { AcademiaDto, CourseReuseDto, CourseSubjectDto, SubjectCourseDto } from '@shared/api';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { ContestOverview } from './courseStudio';
import { api, errorMessage } from '@/lib/api';
import { useAcademia, useAction } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Form';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { ActiveContestCard, RealmBanner, RealmTabs } from '@/components/ui/Realm';
import { cn } from '@/lib/cn';
import { AiWorking, fmtMin, pct, subjectIcon } from './kit';
import { useScene } from '@/lib/themeAssets';

type Tab = 'catalogo' | 'meus' | 'planos' | 'visao';
type Filter = 'todos' | 'andamento' | 'novo' | 'concluido' | 'estruturar';

function badgeOf(s: CourseSubjectDto, top: string | null) {
  if (s.status !== 'ready')
    return {
      text: s.status === 'generating' ? 'Forjando…' : 'A estruturar',
      cls: 'bg-surface-3 text-parchment',
    };
  if (s.progress === 1) return { text: 'Concluído', cls: 'bg-gold text-ink' };
  if (s.lessonsDone > 0 || s.answered > 0)
    return { text: 'Em andamento', cls: 'bg-ruby-dark text-parchment' };
  if (s.id === top) return { text: '✦ Maior peso', cls: 'bg-violet-dark text-parchment' };
  return { text: '+ Novo', cls: 'bg-emerald-dark text-parchment' };
}

function CourseCard({
  s,
  contest,
  top,
  working,
  onStructure,
  onReuse,
}: {
  s: CourseSubjectDto;
  contest: AcademiaDto['contest'];
  top: string | null;
  working: boolean;
  onStructure: () => void;
  onReuse: (r: CourseReuseDto) => void;
}) {
  const b = badgeOf(s, top);
  const ready = s.status === 'ready';
  return (
    <li className="frame frame-gold-night relative flex flex-col gap-2 pt-7 text-parchment">
      <span
        className={cn(
          'absolute -top-1 left-2 border-2 border-outline px-2 py-0.5 font-display text-sm font-bold',
          b.cls,
        )}
      >
        {b.text}
      </span>
      <div className="flex gap-3">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-outline bg-surface-2 shadow-[inset_0_0_0_2px_var(--color-gold-dark)]">
          <PixelIcon name={subjectIcon(s.name)} size={48} />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-lg leading-tight font-bold text-gold text-shadow-pixel">
            {s.name}
          </h3>
          {contest ? (
            <p className="text-xs text-muted">
              Concurso: {contest.positionName}
              <br />
              Banca: {contest.boardName ?? '—'}
            </p>
          ) : null}
        </div>
      </div>
      <div>
        <p className="flex justify-between text-sm">
          <span>Progresso:</span>
          <span className="font-display font-bold">{s.progress === null ? '—' : pct(s.progress)}</span>
        </p>
        <span className="pixel-bar mt-1 block h-3" aria-hidden="true">
          <span className="bg-emerald" style={{ width: `${(s.progress ?? 0) * 100}%` }} />
        </span>
      </div>
      <ul className="flex justify-between gap-1 text-xs whitespace-nowrap">
        <li className="flex items-center gap-1">
          <PixelIcon name="books" size={18} />
          {ready ? `${s.lessons} aulas` : `${s.topics} tópicos`}
        </li>
        <li className="flex items-center gap-1">
          <PixelIcon name="hourglass" size={18} />
          {ready ? fmtMin(s.totalMinutes) : '—'}
        </li>
        <li className="flex items-center gap-1" title="Questões no seu banco">
          <PixelIcon name="scroll" size={18} />
          {s.bankQuestions} quest.
        </li>
      </ul>
      {working || s.status === 'generating' ? (
        <AiWorking
          className="!p-2"
          title="O Pedagogo está estruturando o curso"
          detail="Módulos, aulas, objetivos e roteiros cobrindo todos os tópicos do edital."
        />
      ) : ready ? (
        <PixelLinkButton
          to={`/app/academia/${s.id}`}
          variant={s.lessonsDone > 0 ? 'primary' : 'secondary'}
          icon="arrowright"
          full
        >
          {s.lessonsDone > 0 ? 'Continuar Estudo' : 'Iniciar Curso'}
        </PixelLinkButton>
      ) : (
        <>
          {s.status === 'failed' && s.error ? <p className="text-xs text-ruby">{s.error}</p> : null}
          {s.reuse ? (
            <div
              className="border-2 border-emerald-dark bg-emerald-dark/30 p-2 text-xs"
              data-testid="reaproveitar"
            >
              <p className="font-display text-sm font-bold text-emerald">Disciplina em comum</p>
              <p>
                Você já tem <b>{s.reuse.sourceSubjectName}</b> em {s.reuse.sourceContest}: {s.reuse.lessons}{' '}
                aulas ({s.reuse.lessonsReady} escritas), cobrindo {s.reuse.topicsCovered} de{' '}
                {s.reuse.topicsTotal} tópicos deste edital.
              </p>
              <PixelButton className="mt-1.5" icon="books" full onClick={() => onReuse(s.reuse!)}>
                Reaproveitar curso (sem IA)
              </PixelButton>
            </div>
          ) : null}
          <PixelButton variant={s.reuse ? 'ghost' : 'ai'} icon="anvil" full onClick={onStructure}>
            {s.status === 'failed' ? 'Tentar de novo' : s.reuse ? 'Gerar curso novo' : 'Estruturar curso'}
          </PixelButton>
        </>
      )}
    </li>
  );
}

/** T50 — Academia Legacy: catálogo de cursos gerados a partir do edital aprovado. */
export function AcademiaPage() {
  const studyBg = useScene('study');
  useDocumentTitle('Academia Legacy');
  const q = useAcademia();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('catalogo');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');
  const [list, setList] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const structure = useAction(
    (id: string) => {
      setWorking(id);
      return api<SubjectCourseDto>(`/api/academia/subjects/${id}/structure`, { method: 'POST' });
    },
    {
      success: () => 'Curso estruturado pelo Pedagogo!',
      failure: (o) => (o.subject.status === 'failed' ? (o.subject.error ?? 'Falha ao estruturar.') : null),
      onDone: () => setWorking(null),
      onFail: () => setWorking(null),
    },
  );
  const [reuseAsk, setReuseAsk] = useState<{ s: CourseSubjectDto; r: CourseReuseDto } | null>(null);
  const reuse = useAction(
    (v: { targetId: string; sourceId: string }) =>
      api<SubjectCourseDto>(`/api/academia/subjects/${v.targetId}/reuse`, {
        body: { sourceSubjectId: v.sourceId },
      }),
    {
      success: () => 'Curso reaproveitado! Suas aulas e seu progresso vieram junto.',
      onDone: (o) => {
        setReuseAsk(null);
        nav(`/app/academia/${o.subject.id}`);
      },
      onFail: () => setReuseAsk(null),
    },
  );
  const d = q.data;
  const top = useMemo(() => {
    const s = [...(d?.subjects ?? [])].sort(
      (a, b) => (b.editalQuestions ?? 0) * (b.weight ?? 1) - (a.editalQuestions ?? 0) * (a.weight ?? 1),
    )[0];
    return s && (s.editalQuestions ?? 0) > 0 ? s.id : null;
  }, [d]);
  const subjects = (d?.subjects ?? []).filter((s) => {
    const n = s.name.toLowerCase().includes(search.trim().toLowerCase());
    const f =
      filter === 'todos' ||
      (filter === 'andamento' &&
        s.status === 'ready' &&
        (s.lessonsDone > 0 || s.answered > 0) &&
        s.progress !== 1) ||
      (filter === 'novo' && s.status === 'ready' && s.lessonsDone === 0) ||
      (filter === 'concluido' && s.progress === 1) ||
      (filter === 'estruturar' && s.status !== 'ready');
    return n && f && (tab !== 'meus' || s.lessonsDone > 0 || s.answered > 0);
  });
  const mine = (d?.subjects ?? []).filter((s) => s.lessonsDone > 0 || s.answered > 0).length;
  const total = (d?.subjects ?? []).reduce(
    (a, s) => ({
      lessons: a.lessons + s.lessons,
      minutes: a.minutes + s.totalMinutes,
      bank: a.bank + s.bankQuestions,
      done: a.done + s.lessonsDone,
    }),
    { lessons: 0, minutes: 0, bank: 0, done: 0 },
  );
  const pending = (d?.subjects ?? []).filter((s) => s.status !== 'ready').length;

  return (
    <>
      <RealmBanner
        icon="cap"
        title="Academia Legacy"
        subtitle="Seu centro de estudos para concursos públicos."
        right={<ActiveContestCard />}
      />
      <RealmTabs<Tab | 'forja'>
        label="Seções da Academia"
        value={tab}
        onChange={(v) => v !== 'forja' && setTab(v)}
        items={[
          { id: 'catalogo', label: 'Catálogo de Cursos', icon: 'atlas' },
          { id: 'meus', label: `Meus Cursos (${mine})`, icon: 'books' },
          { id: 'planos', label: 'Planos de Aula', icon: 'calendar' },
          { id: 'visao', label: 'Visão do Curso', icon: 'map' },
          { id: 'forja', label: 'Forja do Conhecimento', icon: 'anvil', to: '/app/academia/forja' },
        ]}
      />

      <section className="frame frame-gold mb-3 grid gap-0 overflow-hidden p-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div
          className="relative min-h-[150px] bg-cover"
          style={{
            backgroundImage: `url(${studyBg.url})`,
            backgroundPosition: studyBg.pixel ? '35% 70%' : '50% 60%',
            imageRendering: studyBg.rendering,
          }}
          aria-hidden="true"
        >
          <OracleSprite scale={3} className="absolute bottom-2 left-[42%]" />
        </div>
        <div className="flex items-center gap-3 bg-parchment px-5 py-4 text-ink">
          <PixelIcon name="crown" size={48} className="shrink-0" />
          <div>
            <p className="font-display text-2xl leading-tight font-bold">
              Cursos personalizados a partir do seu edital
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              Aulas didáticas, videoaulas reais, questões no estilo da banca e avaliações corrigidas,
              organizadas de acordo com o seu concurso.
            </p>
          </div>
        </div>
        <ul className="flex flex-col justify-center gap-1.5 bg-night-deep px-5 py-4 text-parchment">
          {[
            'Aulas completas do básico ao avançado',
            'Vídeos selecionados (YouTube Data API)',
            'Questões inéditas no estilo da banca',
            'Progresso, flashcards e revisões inteligentes',
          ].map((t) => (
            <li key={t} className="flex items-center gap-2 font-semibold">
              <PixelIcon name="check" size={20} /> {t}
            </li>
          ))}
        </ul>
      </section>

      {q.isLoading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[300px]" />
          ))}
        </div>
      ) : q.isError || !d ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : !d.contest ? (
        <EmptyState
          icon="atlas"
          title="Escolha seu concurso principal"
          description="A Academia monta os cursos a partir do concurso e do edital aprovados."
          action={
            <PixelLinkButton to="/app/concursos/novo" icon="flag">
              Cadastrar concurso
            </PixelLinkButton>
          }
        />
      ) : d.subjects.length === 0 ? (
        <EmptyState
          icon="scroll"
          title="Falta o programa do edital"
          description="Importe e aprove o edital no Arquivo Real. As disciplinas e tópicos viram cursos aqui."
          action={
            <PixelLinkButton to="/app/editais" icon="scroll">
              Abrir o Arquivo Real
            </PixelLinkButton>
          }
        />
      ) : tab === 'planos' ? (
        <LessonPlans d={d} />
      ) : tab === 'visao' ? (
        <section className="frame frame-parchment">
          <ContestOverview d={d} />
        </section>
      ) : (
        <>
          <div className="frame frame-sm mb-3 flex flex-wrap items-center gap-2 bg-surface text-parchment">
            <label className="flex min-w-[220px] flex-1 items-center gap-2">
              <PixelIcon name="search" size={22} />
              <span className="sr-only">Buscar disciplina</span>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar curso ou disciplina…"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="sr-only">Status</span>
              <Select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="w-auto">
                <option value="todos">Status: Todos</option>
                <option value="andamento">Em andamento</option>
                <option value="novo">Não iniciados</option>
                <option value="concluido">Concluídos</option>
                <option value="estruturar">A estruturar</option>
              </Select>
            </label>
            <div className="flex gap-1" role="group" aria-label="Visualização">
              <button
                type="button"
                className="hud-btn"
                aria-pressed={!list}
                onClick={() => setList(false)}
                aria-label="Grade"
              >
                <PixelIcon name="menu" size={20} />
              </button>
              <button
                type="button"
                className="hud-btn"
                aria-pressed={list}
                onClick={() => setList(true)}
                aria-label="Lista"
              >
                <PixelIcon name="scroll" size={20} />
              </button>
            </div>
            {pending > 0 ? (
              <PixelButton variant="ai" icon="anvil" onClick={() => nav('/app/academia/forja')}>
                Estruturar {pending} curso(s) na Forja
              </PixelButton>
            ) : null}
          </div>

          {subjects.length === 0 ? (
            <EmptyState
              icon="books"
              title="Nenhum curso neste filtro"
              description="Ajuste a busca ou o status."
            />
          ) : (
            <ul className={cn('grid gap-3', list ? 'grid-cols-1' : 'md:grid-cols-2 xl:grid-cols-4')}>
              {subjects.map((s) => (
                <CourseCard
                  key={s.id}
                  s={s}
                  contest={d.contest}
                  top={top}
                  working={structure.isPending && working === s.id}
                  onStructure={() => structure.mutate(s.id)}
                  onReuse={(r) => setReuseAsk({ s, r })}
                />
              ))}
              {tab === 'catalogo' && !search && filter === 'todos' ? (
                <li className="frame frame-violet relative flex flex-col gap-2 pt-7 text-parchment">
                  <span className="absolute -top-1 left-2 border-2 border-outline bg-gold px-2 py-0.5 font-display text-sm font-bold text-ink">
                    ♛ Trilha Completa
                  </span>
                  <div className="flex gap-3">
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-outline bg-surface-2">
                      <PixelIcon name="castle" size={48} />
                    </span>
                    <div>
                      <h3 className="font-display text-lg leading-tight font-bold text-gold">
                        Curso Completo do Edital
                      </h3>
                      <p className="text-xs text-muted">
                        Todas as disciplinas do concurso em uma trilha integrada.
                      </p>
                    </div>
                  </div>
                  <p className="flex justify-between text-sm">
                    <span>Progresso Geral:</span>
                    <span className="font-display font-bold">
                      {total.lessons ? pct(total.done / total.lessons) : '—'}
                    </span>
                  </p>
                  <span className="pixel-bar block h-3" aria-hidden="true">
                    <span
                      className="bg-emerald"
                      style={{ width: `${total.lessons ? (total.done / total.lessons) * 100 : 0}%` }}
                    />
                  </span>
                  <ul className="grid grid-cols-3 gap-1 text-center text-xs">
                    <li>{total.lessons} aulas</li>
                    <li>{fmtMin(total.minutes)}</li>
                    <li>{total.bank} questões</li>
                  </ul>
                  <PixelLinkButton to="/app/academia/forja" variant="ai" icon="anvil" full>
                    Acessar Trilha
                  </PixelLinkButton>
                </li>
              ) : null}
            </ul>
          )}
          <div aria-hidden="true" className="mt-3 flex items-center gap-2">
            <span className="h-[3px] flex-1 bg-gradient-to-r from-transparent to-gold" />
            <PixelIcon name="crown" size={30} />
            <span className="h-[3px] flex-1 bg-gradient-to-l from-transparent to-gold" />
          </div>
          <p className="mt-1 text-center text-sm text-muted">
            Exibindo {subjects.length} de {d.subjects.length} cursos · {d.contest.agency} —{' '}
            {d.contest.positionName}
          </p>
        </>
      )}
      <ConfirmDialog
        open={!!reuseAsk}
        title={reuseAsk ? `Reaproveitar ${reuseAsk.r.sourceSubjectName}?` : ''}
        confirmLabel="Reaproveitar"
        variant="primary"
        loading={reuse.isPending}
        onCancel={() => setReuseAsk(null)}
        onConfirm={() =>
          reuseAsk && reuse.mutate({ targetId: reuseAsk.s.id, sourceId: reuseAsk.r.sourceSubjectId })
        }
        description={
          reuseAsk ? (
            <div className="flex flex-col gap-2 text-sm">
              <p>
                O curso de <b>{reuseAsk.r.sourceSubjectName}</b> ({reuseAsk.r.sourceContest}) será copiado
                para <b>{reuseAsk.s.name}</b> deste concurso: módulos, planos, aulas já escritas, vídeos e seu
                progresso. Nenhum token de IA é usado e o curso original não muda.
              </p>
              {reuseAsk.r.missingTopics.length ? (
                <div>
                  <p className="font-semibold">
                    {reuseAsk.r.missingTopics.length} tópico(s) deste edital não estão no curso de origem e
                    viram aulas planejadas em “Tópicos exclusivos deste edital”:
                  </p>
                  <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-xs">
                    {reuseAsk.r.missingTopics.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p>Todos os tópicos deste edital estão cobertos pelo curso de origem.</p>
              )}
              <p className="text-xs">
                As avaliações das aulas são refeitas para este concurso quando você abrir cada aula.
              </p>
            </div>
          ) : null
        }
      />
    </>
  );
}

function LessonPlans({ d }: { d: AcademiaDto }) {
  if (!d.plans.length)
    return (
      <EmptyState
        icon="scroll"
        title="Nenhum plano de aula ainda"
        description="Estruture os cursos (individualmente ou na Forja) para gerar os planos de aula."
        action={
          <PixelLinkButton to="/app/academia/forja" variant="ai" icon="anvil">
            Abrir a Forja
          </PixelLinkButton>
        }
      />
    );
  const groups = d.subjects
    .map((s) => ({ s, plans: d.plans.filter((p) => p.subjectId === s.id) }))
    .filter((g) => g.plans.length);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {groups.map(({ s, plans }) => (
        <section key={s.id} className="frame frame-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-xl font-bold">
            <PixelIcon name={subjectIcon(s.name)} size={28} /> {s.name}
          </h2>
          <ol className="flex flex-col gap-1">
            {plans.map((p, i) => (
              <li key={p.lessonId}>
                <Link
                  to={`/app/academia/aula/${p.lessonId}/plano`}
                  className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft px-2 py-1.5 hover:border-gold-dark"
                >
                  <PixelIcon
                    name={p.done ? 'check' : p.status === 'ready' ? 'openbook' : 'scroll'}
                    size={20}
                  />
                  <span className="w-7 font-display font-bold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.title}</span>
                  <span className="hidden text-xs text-ink-soft sm:inline">{p.moduleTitle}</span>
                  <span className="text-xs font-bold">{p.durationMin} min</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
