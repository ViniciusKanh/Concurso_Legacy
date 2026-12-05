import { useState } from 'react';
import { CourseOverview } from './courseStudio';
import { Link, useNavigate, useParams } from 'react-router';
import type { AttemptDto, ModuleDto, SubjectCourseDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useAcademia, useAction, useCourse } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Tabs } from '@/components/ui/Navigation';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { useDashboard } from '@/lib/session';
import { cn } from '@/lib/cn';
import { AiWorking, fmtMin, pct, subjectIcon } from './kit';

function ModuleRow({
  m,
  i,
  active,
  onSelect,
}: {
  m: ModuleDto;
  i: number;
  active: boolean;
  onSelect: () => void;
}) {
  const done = m.lessons.length > 0 && m.progress === 1;
  const started = m.lessons.some((l) => l.stepsDone > 0);
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className={cn(
          'flex w-full items-center gap-3 border-2 px-3 py-2 text-left',
          active ? 'border-gold-dark bg-gold/35' : 'border-parchment-3 bg-paper-soft hover:border-gold-dark',
        )}
      >
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center border-2 border-outline',
            done ? 'bg-emerald' : started ? 'bg-gold' : 'bg-parchment-2',
          )}
        >
          <PixelIcon name={done ? 'check' : started ? 'castle' : 'scroll'} size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display font-bold">
            Módulo {i + 1} – {m.title.replace(/^m[óo]dulo\s*\d+\s*[–—-]\s*/i, '')}
          </span>
          <span className="block text-xs text-ink-soft">
            {m.lessons.length} {m.lessons.length === 1 ? 'aula' : 'aulas'} | {fmtMin(m.minutes)} ·{' '}
            {m.bankQuestions} questões
          </span>
        </span>
        <span
          className={cn(
            'border-2 border-outline px-2 py-0.5 font-display text-sm font-bold',
            done
              ? 'bg-emerald text-ink'
              : m.progress > 0
                ? 'bg-gold text-ink'
                : 'bg-parchment-2 text-ink-soft',
          )}
        >
          {pct(m.progress)}
        </span>
      </button>
    </li>
  );
}

/** T51 — Disciplinas e Módulos de Aprendizagem. */
export function SubjectPage() {
  const { subjectId = '' } = useParams();
  const q = useCourse(subjectId);
  const all = useAcademia();
  const dash = useDashboard();
  const nav = useNavigate();
  const [tab, setTab] = useState('modulos');
  const [sel, setSel] = useState<string | null>(null);
  useDocumentTitle(q.data?.subject.name ?? 'Disciplina');
  const structure = useAction(
    () => api<SubjectCourseDto>(`/api/academia/subjects/${subjectId}/structure`, { method: 'POST' }),
    {
      success: () => 'Curso estruturado pelo Pedagogo!',
      failure: (o) => (o.subject.status === 'failed' ? (o.subject.error ?? 'Falha ao estruturar.') : null),
    },
  );
  const practice = useAction(
    () => api<AttemptDto>('/api/arena/practice', { body: { subjectId, count: 10 } }),
    { onDone: (a) => nav(`/app/questoes/${a.id}`) },
  );
  const gen = useAction(() => api<{ created: number }>('/api/arena/generate', { body: { subjectId } }), {
    success: (o) => `${o.created} questões inéditas adicionadas ao seu banco.`,
  });

  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const s = d.subject;
  const mod =
    d.modules.find((m) => m.id === sel) ?? d.modules.find((m) => m.progress < 1) ?? d.modules[0] ?? null;
  const next = mod?.lessons.find((l) => !l.done) ?? mod?.lessons[0] ?? null;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="cap" size={36} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">
          <Link to="/app/academia" className="hover:underline">
            Academia Legacy
          </Link>{' '}
          <span className="text-parchment">›</span> Disciplinas e Módulos
        </h1>
      </header>

      <div className="grid gap-3 xl:grid-cols-[260px_minmax(0,1fr)_280px]">
        <aside className="frame frame-parchment self-start">
          <h2 className="mb-2 font-display text-lg font-bold">Disciplinas do Concurso</h2>
          <ul className="flex flex-col gap-1">
            {(all.data?.subjects ?? []).map((x) => (
              <li key={x.id}>
                <Link
                  to={`/app/academia/${x.id}`}
                  aria-current={x.id === s.id ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2 border-2 px-2 py-1.5 text-sm',
                    x.id === s.id
                      ? 'border-gold-dark bg-gold/40 font-bold'
                      : 'border-transparent hover:border-parchment-3',
                  )}
                >
                  <PixelIcon name={subjectIcon(x.name)} size={22} />
                  <span className="min-w-0 flex-1 truncate">{x.name}</span>
                  <span className="font-display font-bold">
                    {x.progress === null ? '—' : pct(x.progress)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </aside>

        <section className="frame frame-parchment min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-gold">
              <PixelIcon name={subjectIcon(s.name)} size={40} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl leading-tight font-bold">{s.name}</h2>
              <p className="text-sm text-ink-soft">
                {s.topics} tópicos no edital
                {s.editalQuestions ? ` · ${s.editalQuestions} questões na prova` : ''}
                {s.weight ? ` · peso ${s.weight}` : ''}
              </p>
            </div>
            <div className="w-full pr-1 sm:w-56">
              <p className="flex justify-between font-display text-sm font-bold">
                Progresso da Disciplina <span>{s.progress === null ? '—' : pct(s.progress)}</span>
              </p>
              <span className="pixel-bar mt-1 block h-3.5" aria-hidden="true">
                <span className="bg-emerald" style={{ width: `${(s.progress ?? 0) * 100}%` }} />
              </span>
            </div>
          </div>

          {s.status !== 'ready' ? (
            structure.isPending || s.status === 'generating' ? (
              <AiWorking
                title="O Pedagogo está estruturando este curso"
                detail={`Organizando ${s.topics} tópicos do edital em módulos progressivos, aulas, objetivos e roteiros.`}
              />
            ) : (
              <EmptyState
                tone="parchment"
                icon="anvil"
                title="Curso ainda não estruturado"
                description={
                  s.error ??
                  'O Pedagogo (Gemini) organiza todos os tópicos do edital em módulos e aulas do básico ao avançado. Leva cerca de 1 minuto.'
                }
                action={
                  <PixelButton variant="ai" icon="anvil" onClick={() => structure.mutate(undefined)}>
                    {s.status === 'failed' ? 'Tentar de novo' : 'Estruturar curso'}
                  </PixelButton>
                }
              />
            )
          ) : (
            <Tabs
              label="Seções da disciplina"
              value={tab}
              onChange={setTab}
              items={[
                {
                  id: 'modulos',
                  label: 'Módulos',
                  icon: 'castle',
                  content: (
                    <>
                      <p className="mb-2 inline-block bg-gold-dark px-3 py-1 font-display font-bold text-gold-light">
                        Módulos de Aprendizagem ({d.modules.length})
                      </p>
                      {d.warnings.map((w) => (
                        <p key={w} className="mb-2 flex gap-2 text-xs text-ink-soft">
                          <PixelIcon name="info" size={16} /> {w}
                        </p>
                      ))}
                      <ul className="flex flex-col gap-1.5">
                        {d.modules.map((m, i) => (
                          <ModuleRow
                            key={m.id}
                            m={m}
                            i={i}
                            active={m.id === mod?.id}
                            onSelect={() => setSel(m.id)}
                          />
                        ))}
                      </ul>
                    </>
                  ),
                },
                {
                  id: 'aulas',
                  label: 'Aulas',
                  icon: 'books',
                  content: (
                    <ol className="flex flex-col gap-1">
                      {d.modules.flatMap((m, mi) =>
                        m.lessons.map((l, li) => (
                          <li key={l.id}>
                            <Link
                              to={`/app/academia/aula/${l.id}/plano`}
                              className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft px-2 py-1.5 text-sm hover:border-gold-dark"
                            >
                              <PixelIcon
                                name={l.done ? 'check' : l.status === 'ready' ? 'openbook' : 'scroll'}
                                size={20}
                              />
                              <span className="w-12 font-display font-bold">
                                {mi + 1}.{li + 1}
                              </span>
                              <span className="min-w-0 flex-1 truncate font-semibold">{l.title}</span>
                              {l.bestScore !== null ? (
                                <span className="border-2 border-outline bg-emerald px-1 text-xs font-bold">
                                  {pct(l.bestScore)}
                                </span>
                              ) : null}
                              <span className="text-xs">{l.durationMin} min</span>
                            </Link>
                          </li>
                        )),
                      )}
                    </ol>
                  ),
                },
                {
                  id: 'estudio',
                  label: 'Estúdio do curso',
                  icon: 'wizard',
                  content: <CourseOverview d={d} />,
                },
                {
                  id: 'programa',
                  label: 'Programa',
                  icon: 'scroll',
                  content: (
                    <ol className="list-decimal pl-6 text-sm">
                      {d.topics.map((t) => (
                        <li key={t.label} className="py-0.5">
                          {t.label}{' '}
                          {t.page ? <span className="text-xs text-ink-soft">(p. {t.page})</span> : null}
                        </li>
                      ))}
                    </ol>
                  ),
                },
                {
                  id: 'questoes',
                  label: 'Questões',
                  icon: 'swords',
                  content: (
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        ['scroll', s.bankQuestions, 'questões no seu banco'],
                        ['target', s.answered, 'respondidas'],
                        ['star', pct(s.accuracy), 'de acerto'],
                      ].map(([icon, v, l]) => (
                        <div
                          key={l as string}
                          className="flex flex-col items-center border-2 border-parchment-3 bg-paper-soft p-3"
                        >
                          <PixelIcon name={icon as 'scroll'} size={32} />
                          <span className="font-display text-2xl font-bold">{v}</span>
                          <span className="text-xs">{l}</span>
                        </div>
                      ))}
                      <div className="flex flex-col gap-2 sm:col-span-3 sm:flex-row">
                        <PixelButton
                          icon="swords"
                          loading={practice.isPending}
                          disabled={s.bankQuestions < 5}
                          onClick={() => practice.mutate(undefined)}
                        >
                          Treinar 10 questões
                        </PixelButton>
                        <PixelButton
                          variant="ai"
                          icon="wizard"
                          loading={gen.isPending}
                          onClick={() => gen.mutate(undefined)}
                        >
                          Gerar 10 questões inéditas
                        </PixelButton>
                      </div>
                      {gen.isPending ? (
                        <AiWorking
                          className="sm:col-span-3"
                          title="O Examinador está elaborando questões"
                          detail="10 questões no estilo da banca, com gabarito comentado."
                        />
                      ) : null}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </section>

        <aside className="flex flex-col gap-3 self-start">
          <section className="frame frame-parchment">
            <h2 className="mb-2 font-display text-lg font-bold">Módulo Selecionado</h2>
            {mod ? (
              <>
                <p className="flex items-center gap-2 font-display font-bold">
                  <PixelIcon name="castle" size={28} />
                  {mod.title}
                </p>
                {mod.summary ? <p className="mt-1 text-xs text-ink-soft">{mod.summary}</p> : null}
                <p className="mt-2 flex justify-between text-sm">
                  Progresso: <b>{pct(mod.progress)}</b>
                </p>
                <span className="pixel-bar block h-3" aria-hidden="true">
                  <span className="bg-emerald" style={{ width: `${mod.progress * 100}%` }} />
                </span>
                <ul className="mt-2 space-y-1 text-sm">
                  <li className="flex items-center gap-2">
                    <PixelIcon name="books" size={18} /> Aulas: {mod.lessons.filter((l) => l.done).length}/
                    {mod.lessons.length}
                  </li>
                  <li className="flex items-center gap-2">
                    <PixelIcon name="hourglass" size={18} /> Tempo estimado: {fmtMin(mod.minutes)}
                  </li>
                  <li className="flex items-center gap-2">
                    <PixelIcon name="scroll" size={18} /> Questões: {mod.bankQuestions}
                  </li>
                </ul>
                {next ? (
                  <PixelLinkButton
                    to={`/app/academia/aula/${next.id}/plano`}
                    icon="arrowright"
                    full
                    className="mt-3"
                  >
                    Continuar Estudando
                  </PixelLinkButton>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-ink-soft">Estruture o curso para ver os módulos.</p>
            )}
          </section>
          <section className="frame frame-gold-night flex flex-col items-center gap-2 text-center text-parchment">
            <h2 className="font-display text-lg font-bold text-gold">Sua Jornada</h2>
            <HeroSprite avatar={dash.data?.hero.avatar} scale={3} />
            <p className="font-display font-bold">Nível {dash.data?.hero.level ?? 1}</p>
            <p className="text-sm text-muted">
              {s.lessonsDone} de {s.lessons} aulas concluídas nesta disciplina
            </p>
            <PixelLinkButton to="/app/jornada" variant="gold" icon="map" full>
              Continue evoluindo
            </PixelLinkButton>
          </section>
        </aside>
      </div>
    </>
  );
}
