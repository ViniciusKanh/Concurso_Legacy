import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { SubjectCourseDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { akeys, useAcademia, useBoard, useProgressRefresh } from '@/lib/academia';
import { useDashboard, useProfile } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { ActiveContestCard, RealmBanner, StatusChip, StepBar, type ChipTone } from '@/components/ui/Realm';
import { civil, fmtDuration, useNow } from './kit';
import { useScene } from '@/lib/themeAssets';

type StepState = 'done' | 'running' | 'waiting' | 'optional' | 'failed';
interface Log {
  at: string;
  ok: boolean | null;
  text: string;
}

const BADGE: Record<StepState, { cls: string; label: string; icon: IconName }> = {
  done: { cls: 'bg-emerald-dark text-parchment', label: 'Concluído', icon: 'check' },
  running: { cls: 'bg-gold text-ink', label: 'Processando…', icon: 'hourglass' },
  waiting: { cls: 'bg-surface-3 text-parchment', label: 'Aguardando', icon: 'hourglass' },
  optional: { cls: 'bg-blue-dark text-parchment', label: 'Opcional', icon: 'info' },
  failed: { cls: 'bg-ruby-dark text-parchment', label: 'Falhou', icon: 'warning' },
};

const CHIP_TONE: Record<StepState, ChipTone> = {
  done: 'done',
  running: 'processing',
  waiting: 'waiting',
  optional: 'optional',
  failed: 'late',
};

const now = () =>
  new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** T49 — Forja do Conhecimento: estruturação real de todos os cursos do edital, uma disciplina por vez. */
export function ForgePage() {
  useDocumentTitle('Forja do Conhecimento');
  const landscapeBg = useScene('landscape');
  const forgeBg = useScene('forge');
  const a = useAcademia();
  const board = useBoard();
  const dash = useDashboard();
  const profile = useProfile();
  const qc = useQueryClient();
  const refresh = useProgressRefresh();
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [tech, setTech] = useState(false);
  const [started, setStarted] = useState<number | null>(null);
  const [logs, setLogs] = useState<Log[]>([]);
  const stop = useRef(false);
  const tick = useNow(running);
  const log = (ok: boolean | null, text: string) =>
    setLogs((l) => [...l, { at: now(), ok, text }].slice(-60));

  const run = async () => {
    const subjects = (a.data?.subjects ?? []).filter((s) => s.status !== 'ready');
    if (!subjects.length) return;
    stop.current = false;
    setPaused(false);
    setRunning(true);
    setStarted(Date.now());
    log(null, `Iniciando a estruturação de ${subjects.length} disciplina(s)…`);
    for (const s of subjects) {
      if (stop.current) break;
      setCurrent(s.id);
      log(null, `Pedagogo estruturando "${s.name}" (${s.topics} tópicos)…`);
      try {
        const r = await api<SubjectCourseDto>(`/api/academia/subjects/${s.id}/structure`, { method: 'POST' });
        if (r.subject.status === 'ready')
          log(true, `"${s.name}": ${r.modules.length} módulos e ${r.subject.lessons} aulas criadas.`);
        else log(false, `"${s.name}": ${r.subject.error ?? 'falha na estruturação'}`);
      } catch (e) {
        log(false, `"${s.name}": ${errorMessage(e)}`);
      }
      await qc.invalidateQueries({ queryKey: akeys.academia });
    }
    setCurrent(null);
    setRunning(false);
    refresh();
    log(
      stop.current ? null : true,
      stop.current ? 'Processamento interrompido por você.' : 'Forja concluída.',
    );
  };

  if (a.isLoading) return <Skeleton className="h-[600px]" />;
  if (a.isError || !a.data) return <ErrorState message={errorMessage(a.error)} onRetry={() => a.refetch()} />;
  const d = a.data;
  const contest = dash.data?.primaryContest ?? null;
  const subjects = d.subjects;
  const topics = subjects.reduce((x, s) => x + s.topics, 0);
  const ready = subjects.filter((s) => s.status === 'ready').length;
  const lessons = subjects.reduce((x, s) => x + s.lessons, 0);
  const lessonsReady = subjects.reduce((x, s) => x + s.lessonsReady, 0);
  const rep = board.data?.report ?? null;
  const hasAvail = !!profile.data?.availability?.minutesByWeekday.some((m) => m > 0);
  const steps: Array<{ icon: IconName; title: string; detail: string; state: StepState; href?: string }> = [
    {
      icon: 'scroll',
      title: 'Leitura do Edital',
      detail: 'PDF lido pelo Escriba e conferido por você.',
      state: subjects.length ? 'done' : 'waiting',
      href: '/app/editais',
    },
    {
      icon: 'temple',
      title: 'Identificação do Certame',
      detail: 'Órgão, cargo, banca e datas.',
      state: contest?.boardName ? 'done' : subjects.length ? 'optional' : 'waiting',
      href: '/app/concursos',
    },
    {
      icon: 'openbook',
      title: 'Conteúdo Programático',
      detail: `${subjects.length} disciplinas e ${topics} tópicos aprovados.`,
      state: subjects.length ? 'done' : 'waiting',
    },
    {
      icon: 'eye',
      title: 'Pesquisa Histórica',
      detail:
        rep?.status === 'ready'
          ? `${rep.sources.length} fontes consultadas sobre a banca.`
          : 'Perfil da banca e provas anteriores (com fontes).',
      state:
        rep?.status === 'ready'
          ? 'done'
          : rep?.status === 'generating'
            ? 'running'
            : rep?.status === 'failed'
              ? 'failed'
              : 'optional',
      href: '/app/bancas',
    },
    {
      icon: 'chart',
      title: 'Análise de Incidência',
      detail: subjects.some((s) => s.editalQuestions)
        ? 'Distribuição de questões por disciplina no edital.'
        : 'O edital não informa questões por disciplina.',
      state: subjects.some((s) => s.editalQuestions) ? 'done' : subjects.length ? 'optional' : 'waiting',
      href: '/app/bancas',
    },
    {
      icon: 'anvil',
      title: 'Estruturação do Curso',
      detail: `Módulos e aulas: ${ready} de ${subjects.length} disciplinas.`,
      state: running
        ? 'running'
        : subjects.length && ready === subjects.length
          ? 'done'
          : subjects.some((s) => s.status === 'failed')
            ? 'failed'
            : 'waiting',
    },
    {
      icon: 'calendar',
      title: 'Plano de Estudos',
      detail: 'Distribuição pela sua disponibilidade semanal.',
      state: hasAvail ? 'done' : 'waiting',
      href: '/app/planejador',
    },
    {
      icon: 'play',
      title: 'Curadoria de Materiais',
      detail: `Aulas escritas: ${lessonsReady} de ${lessons || '—'} (geradas ao abrir cada aula, com vídeos reais).`,
      state: lessons && lessonsReady === lessons ? 'done' : lessonsReady > 0 ? 'running' : 'waiting',
    },
    {
      icon: 'shield',
      title: 'Validação Final',
      detail: 'Cobertura de todos os tópicos do edital verificada pelo sistema.',
      state: subjects.length && ready === subjects.length ? 'done' : 'waiting',
    },
  ];
  const doneCount = steps.filter((s) => s.state === 'done').length;
  const percent = Math.round((doneCount / steps.length) * 100);
  const pending = subjects.filter((s) => s.status !== 'ready').length;

  return (
    <>
      <RealmBanner
        icon="anvil"
        title="Forja do Conhecimento"
        subtitle="Processamento do Edital: do programa aprovado aos cursos, aulas e avaliações."
        right={
          <nav
            aria-label="Trilha"
            className="flex items-center gap-2 border-[3px] border-gold bg-night-deep px-3 py-2 font-display text-parchment shadow-[2px_2px_0_var(--color-outline)]"
          >
            <PixelIcon name="scroll" size={24} />
            <Link to="/app/editais" className="hover:text-gold">
              Arquivo Real
            </Link>
            › <span>Processar Edital</span>
          </nav>
        }
      />

      <div className="mb-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section
          className="frame frame-gold-night grid overflow-hidden p-0 text-parchment sm:grid-cols-[200px_minmax(0,1fr)]"
          aria-live="polite"
        >
          <div
            aria-hidden="true"
            className="hidden min-h-28 bg-cover sm:block"
            style={{
              backgroundImage: `url(${landscapeBg.url})`,
              backgroundPosition: landscapeBg.pixel ? '32% 50%' : '30% 60%',
              imageRendering: landscapeBg.rendering,
            }}
          />
          <div className="p-3">
            <p className="font-display text-xl font-bold text-gold">
              {running
                ? 'Construindo seu curso personalizado…'
                : percent === 100
                  ? 'Seu curso está forjado!'
                  : 'Pronto para forjar seu curso'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <span className="font-display text-5xl font-bold text-gold-light text-shadow-pixel">
                {percent}%
              </span>
              <StepBar done={doneCount} total={steps.length} />
              <span className="flex items-center gap-1 text-sm">
                <PixelIcon name="hourglass" size={20} />
                {running && started
                  ? `Em andamento: ${fmtDuration(Math.max(0, Math.floor((tick - started) / 1000)))}`
                  : `${doneCount} de ${steps.length} etapas`}
              </span>
            </div>
            <p className="mt-1 flex items-center gap-2 text-sm text-muted">
              <PixelIcon name="gear" size={18} />
              {running
                ? `Estruturando ${subjects.find((s) => s.id === current)?.name ?? '…'} com o Pedagogo (Gemini).`
                : pending
                  ? `${pending} disciplina(s) aguardando estruturação.`
                  : 'Todas as disciplinas estruturadas. As aulas são escritas quando você as abre.'}
            </p>
          </div>
        </section>
        <ActiveContestCard />
      </div>

      <div className="grid gap-3 xl:grid-cols-[320px_minmax(0,1fr)_380px]">
        <div
          className="pixelated relative aspect-[168/150] w-full self-start border-[3px] border-outline bg-no-repeat shadow-[inset_0_0_0_3px_var(--color-gold-dark)]"
          style={{
            backgroundImage: `url(${forgeBg.url})`,
            backgroundSize: forgeBg.pixel ? '100% 100%' : 'cover',
            backgroundPosition: 'center',
            imageRendering: forgeBg.rendering,
          }}
          role="img"
          aria-label="O mago forjando o conhecimento na bigorna"
        >
          <OracleSprite
            scale={3}
            className={cn('absolute bottom-[15%] left-[29%]', running && 'anim-float')}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <section className="frame frame-parchment">
            <ol className="flex flex-col divide-y-2 divide-parchment-3">
              {steps.map((s, i) => {
                const b = BADGE[s.state];
                return (
                  <li
                    key={s.title}
                    className={cn('flex items-center gap-3 py-1.5', s.state === 'running' && 'bg-gold/20')}
                  >
                    <span
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[3px] border-outline',
                        s.state === 'done'
                          ? 'bg-emerald'
                          : s.state === 'running'
                            ? 'bg-gold'
                            : 'bg-parchment-2',
                      )}
                      aria-hidden="true"
                    >
                      {s.state === 'done' ? <PixelIcon name="check" size={14} /> : null}
                    </span>
                    <PixelIcon name={s.icon} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold">
                        {i + 1}.{' '}
                        {s.href ? (
                          <Link to={s.href} className="hover:underline">
                            {s.title}
                          </Link>
                        ) : (
                          s.title
                        )}
                      </p>
                      <p className="text-xs text-ink-soft">{s.detail}</p>
                    </div>
                    <StatusChip tone={CHIP_TONE[s.state]} className="sm:w-28">
                      {b.label}
                    </StatusChip>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <aside className="flex flex-col gap-3">
          <section className="frame frame-parchment">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold">
                <PixelIcon name="scroll" size={24} /> Resumo do Edital (Extraído)
              </h2>
              {subjects.length ? (
                <span className="flex items-center gap-1 border-2 border-outline bg-emerald-dark px-2 py-0.5 text-xs font-bold text-parchment">
                  <PixelIcon name="check" size={14} /> Dados identificados
                </span>
              ) : null}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="flex items-center gap-1 font-bold">
                <PixelIcon name="temple" size={18} /> Concurso:
              </dt>
              <dd>{contest?.agency ?? '—'}</dd>
              <dt className="flex items-center gap-1 font-bold">
                <PixelIcon name="user" size={18} /> Cargo:
              </dt>
              <dd>{contest?.positionName ?? '—'}</dd>
              <dt className="flex items-center gap-1 font-bold">
                <PixelIcon name="scales" size={18} /> Banca:
              </dt>
              <dd>{contest?.boardName ?? '—'}</dd>
              <dt className="flex items-center gap-1 font-bold">
                <PixelIcon name="calendar" size={18} /> Prova:
              </dt>
              <dd>
                {contest?.examDate ? (
                  <>
                    {civil(contest.examDate)}{' '}
                    {contest.daysUntilExam !== null && contest.daysUntilExam >= 0 ? (
                      <span className="border-2 border-outline bg-ruby-dark px-1 text-xs font-bold text-parchment">
                        faltam {contest.daysUntilExam} dias
                      </span>
                    ) : null}
                  </>
                ) : (
                  'Sem data (edital anterior ou não informado)'
                )}
              </dd>
            </dl>
          </section>
          <section className="frame frame-parchment">
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
              <PixelIcon name="books" size={24} /> Disciplinas ({subjects.length})
            </h2>
            <ul className="max-h-[260px] space-y-1 overflow-y-auto text-sm">
              {subjects.map((s) => (
                <li key={s.id} className="flex items-center gap-2">
                  <PixelIcon
                    name={s.status === 'ready' ? 'check' : s.id === current ? 'hourglass' : 'openbook'}
                    size={18}
                  />
                  <Link to={`/app/academia/${s.id}`} className="min-w-0 flex-1 truncate hover:underline">
                    {s.name}
                  </Link>
                  <span className="shrink-0 border-2 border-outline bg-blue-dark px-1.5 text-xs font-bold text-parchment">
                    {s.editalQuestions ? `${s.editalQuestions} questões` : `${s.topics} tópicos`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="frame frame-parchment">
          <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
            <PixelIcon name="quill" size={24} /> Registro de Atividades
          </h2>
          <ol className="max-h-[150px] overflow-y-auto font-mono text-sm" aria-live="polite">
            <li className="flex gap-2">
              <span className="text-ink-soft">[estado]</span>
              <PixelIcon name={subjects.length ? 'check' : 'info'} size={16} />
              Programa aprovado: {subjects.length} disciplinas e {topics} tópicos.
            </li>
            <li className="flex gap-2">
              <span className="text-ink-soft">[estado]</span>
              <PixelIcon name={ready === subjects.length && subjects.length ? 'check' : 'info'} size={16} />
              Cursos estruturados: {ready}/{subjects.length} · aulas planejadas: {lessons} · aulas escritas:{' '}
              {lessonsReady}.
            </li>
            {logs.map((l, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-ink-soft">[{l.at}]</span>
                <PixelIcon name={l.ok === null ? 'gear' : l.ok ? 'check' : 'warning'} size={16} />
                {l.text}
              </li>
            ))}
          </ol>
        </section>
        <section className="frame frame-parchment">
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
            <PixelIcon name="atlas" size={24} /> Fontes Utilizadas
            {rep?.sources.length ? (
              <Link
                to="/app/bancas"
                className="ml-auto border-2 border-outline px-2 text-xs hover:bg-gold/30"
              >
                Abrir fontes ↗
              </Link>
            ) : null}
          </h2>
          <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {(
              [
                ['pdf', 'Editais', subjects.length ? 1 : 0],
                ['scroll', 'Questões', subjects.reduce((x, s) => x + s.bankQuestions, 0)],
                ['play', 'Aulas', lessonsReady],
                ['atlas', 'Fontes web', rep?.sources.length ?? 0],
              ] as const
            ).map(([icon, label, v]) => (
              <li key={label} className="flex items-center gap-1.5">
                <PixelIcon name={icon} size={24} /> {label}: <b>{v}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {tech ? (
        <section className="frame frame-sm mt-3 bg-surface text-sm text-parchment">
          <p className="font-display font-bold text-gold">Detalhes técnicos</p>
          <p>
            Papéis de IA (templates versionados): Pedagogo pedagogo-v1 · Professor professor-v1 · Examinador
            examinador-v1 · Explorador explorador-v1.
          </p>
          <p>
            Cada disciplina é uma etapa idempotente no servidor (reserva atômica, retomável após 6 min em caso
            de queda). Sem progresso simulado.
          </p>
          <p>Edital: {d.contest ? `${d.contest.agency} — ${d.contest.positionName}` : '—'}.</p>
        </section>
      ) : null}

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <PixelButton
          variant="danger"
          size="lg"
          icon="close"
          disabled={!running}
          onClick={() => {
            stop.current = true;
            log(
              null,
              'Cancelamento solicitado: a disciplina atual termina e as próximas não serão iniciadas.',
            );
          }}
        >
          Cancelar Processamento
        </PixelButton>
        {running ? (
          <PixelButton
            variant="secondary"
            size="lg"
            icon="hourglass"
            onClick={() => {
              stop.current = true;
              setPaused(true);
              log(null, 'Pausa solicitada após a disciplina atual.');
            }}
          >
            Pausar
          </PixelButton>
        ) : (
          <PixelButton variant="ai" size="lg" icon="anvil" disabled={!pending} onClick={() => void run()}>
            {paused ? 'Continuar' : pending ? `Forjar ${pending} curso(s)` : 'Tudo forjado'}
          </PixelButton>
        )}
        <PixelButton variant="secondary" size="lg" icon="scroll" onClick={() => setTech((t) => !t)}>
          {tech ? 'Ocultar Detalhes' : 'Ver Detalhes Técnicos'}
        </PixelButton>
        <PixelLinkButton to="/app/academia" size="lg" icon="arrowright">
          Ir para o Curso
        </PixelLinkButton>
      </div>
    </>
  );
}
