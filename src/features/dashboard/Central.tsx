/**
 * Central da Jornada — composição fiel ao protótipo (tela principal):
 * faixa de título com coroa, cena do herói, aula em destaque, concurso principal, 4 indicadores,
 * Mapa das Disciplinas, Missões de hoje, Semana de estudos, Ritmo do Herói, Conquistas e Oráculo.
 * Tudo com dados reais; estados vazios honestos (sem números fictícios).
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { DashboardDto, MissionDto } from '@shared/api';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { HeroSprite, OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelLinkButton } from '@/components/ui/Button';
import { subjectIcon } from '@/features/academia/kit';
import sceneUrl from '@/assets/scenes/login-scene.png';

type D = DashboardDto;
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WEEK_LABEL = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const STEP_NAMES = [
  'Introdução',
  'Objetivos',
  'Fundamentos',
  'Exemplos',
  'Videoaulas',
  'Exercícios',
  'Resumo',
  'Avaliação',
];

const hours = (min: number) => {
  if (min <= 0) return '0 h';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? (h ? `${h}h${String(m).padStart(2, '0')}` : `${m} min`) : `${h} h`;
};

/** Fita de título (vermelha ou azul) com pontas recortadas, como nos protótipos. */
export function Ribbon({
  children,
  icon,
  tone = 'ruby',
  as: H = 'h2',
}: {
  children: ReactNode;
  icon?: IconName;
  tone?: 'ruby' | 'blue';
  as?: 'h2' | 'h3';
}) {
  return (
    <H
      className={cn(
        'inline-flex items-center gap-2 py-1 pr-6 pl-3 font-display text-lg leading-tight font-bold text-parchment text-shadow-pixel',
        tone === 'ruby' ? 'bg-ruby-dark' : 'bg-blue-dark',
      )}
      style={{
        clipPath: 'polygon(0 0, 100% 0, calc(100% - 12px) 50%, 100% 100%, 0 100%)',
        boxShadow: 'inset 0 -3px 0 rgb(0 0 0 / 0.25), inset 0 2px 0 rgb(255 255 255 / 0.15)',
      }}
    >
      {icon ? <PixelIcon name={icon} size={24} /> : null}
      {children}
    </H>
  );
}

/** Cabeçalho escuro simples (painéis da última linha). */
function NightHeader({ icon, children, extra }: { icon: IconName; children: ReactNode; extra?: ReactNode }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 border-b-2 border-gold-dark/60 pb-2">
      <PixelIcon name={icon} size={26} />
      <h2 className="font-display text-lg font-bold text-parchment text-shadow-pixel">{children}</h2>
      {extra ? <div className="ml-auto">{extra}</div> : null}
    </div>
  );
}

/** Faixa de título com coroa, subtítulo e ornamento dourado. */
export function CentralTitle({ subtitle }: { subtitle: string }) {
  return (
    <header className="frame frame-gold-night relative mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 overflow-hidden py-2">
      <span
        aria-hidden="true"
        className="absolute top-1/2 left-1 h-3 w-3 -translate-y-1/2 rotate-45 border-2 border-outline bg-gold"
      />
      <span className="ml-4 flex items-center gap-3">
        <PixelIcon name="crown" size={44} />
        <h1 className="font-display text-3xl font-bold text-gold text-shadow-pixel sm:text-[2.6rem] sm:leading-none">
          Central da Jornada
        </h1>
      </span>
      <p className="font-display text-lg text-parchment sm:text-xl">{subtitle}</p>
      <span aria-hidden="true" className="ml-auto hidden flex-1 items-center gap-1 pr-4 lg:flex">
        <span className="h-[3px] flex-1 bg-gradient-to-r from-transparent via-gold-dark to-gold" />
        <span className="h-2.5 w-2.5 rotate-45 border-2 border-outline bg-gold" />
        <span className="h-[3px] w-8 bg-gold" />
        <span className="h-3.5 w-3.5 rotate-45 border-2 border-outline bg-gold" />
      </span>
    </header>
  );
}

/** Cena do herói diante do castelo ao entardecer (pixel art do reino). */
export function SceneCard({ hero, progress }: { hero: D['hero']; progress: number }) {
  return (
    <section
      aria-label="Seu herói na jornada"
      className="frame frame-gold-night relative min-h-[220px] overflow-hidden p-0 lg:col-span-4"
    >
      <div
        className="pixelated absolute inset-0 bg-cover"
        style={{ backgroundImage: `url(${sceneUrl})`, backgroundPosition: '62% 75%' }}
        aria-hidden="true"
      />
      <div
        className="absolute bottom-[4%] left-[7%] drop-shadow-[3px_3px_0_rgb(0_0_0_/_0.45)]"
        aria-hidden="true"
      >
        <HeroSprite avatar={hero.avatar} scale={3} />
      </div>
      <p className="absolute top-2 right-2 border-2 border-outline bg-night/85 px-2 py-0.5 font-display text-xs font-bold text-gold">
        {progress > 0 ? `${Math.round(progress * 100)}% do caminho` : 'O castelo aguarda'}
      </p>
    </section>
  );
}

/** Aula em destaque: a próxima aula real (em andamento ou a seguinte). */
export function FeaturedLesson({ c }: { c: D['campaign'] }) {
  const k = c.continue;
  return (
    <section
      aria-labelledby="aula-destaque"
      className="frame frame-gold-night flex flex-col text-parchment lg:col-span-4"
    >
      <div id="aula-destaque" className="-mt-1 mb-3">
        <Ribbon>Aula em destaque</Ribbon>
      </div>
      {k ? (
        <>
          <div className="flex items-start gap-3">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-outline bg-surface shadow-[inset_0_0_0_2px_var(--color-gold-dark)]">
              <PixelIcon name="redbook" size={48} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight font-bold text-shadow-pixel">{k.title}</p>
              <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                <PixelIcon name={subjectIcon(k.subjectName)} size={16} />
                {k.subjectName} • Módulo {k.moduleIndex + 1}
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 border-2 border-violet-dark bg-violet-dark/40 px-2 py-0.5 text-xs font-bold">
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-2.5 w-2.5 rounded-full border-2',
                    k.started ? 'border-gold bg-gold' : 'border-parchment',
                  )}
                />
                {k.started
                  ? `Em andamento · ${k.stepsDone}/${k.totalSteps} etapas`
                  : k.status === 'ready'
                    ? 'Pronta para começar'
                    : 'Não iniciada'}
              </p>
            </div>
          </div>
          {k.started ? (
            <ol
              className="mt-3 grid grid-cols-8 gap-1"
              aria-label={`${k.stepsDone} de ${k.totalSteps} etapas concluídas`}
            >
              {STEP_NAMES.map((n, i) => (
                <li
                  key={n}
                  title={n}
                  className={cn(
                    'h-2.5 border-2 border-outline',
                    i < k.stepsDone ? 'bg-emerald' : 'bg-surface-3',
                  )}
                />
              ))}
            </ol>
          ) : null}
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <PixelLinkButton
              to={
                k.status === 'ready'
                  ? `/app/academia/aula/${k.lessonId}`
                  : `/app/academia/aula/${k.lessonId}/plano`
              }
              icon="play"
              className="flex-1"
            >
              {k.started ? 'Continuar aula' : 'Iniciar aula'}
            </PixelLinkButton>
            <PixelLinkButton
              to={`/app/academia/${k.subjectId}`}
              variant="secondary"
              icon="books"
              className="flex-1"
            >
              Ver módulos
            </PixelLinkButton>
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col items-start gap-2">
          <p className="font-display text-xl font-bold">
            {c.subjects.length ? 'Seus cursos ainda não foram forjados' : 'A campanha começa pelo edital'}
          </p>
          <p className="text-sm text-muted">
            {c.subjects.length
              ? 'O programa do edital já está aprovado. Estruture os cursos e a primeira aula aparece aqui.'
              : 'Importe e aprove o edital no Arquivo Real para gerar disciplinas, módulos e aulas.'}
          </p>
          <PixelLinkButton
            to={c.subjects.length ? '/app/academia/forja' : '/app/editais'}
            variant={c.subjects.length ? 'ai' : 'primary'}
            icon={c.subjects.length ? 'anvil' : 'scroll'}
            className="mt-auto"
          >
            {c.subjects.length ? 'Abrir a Forja' : 'Ir ao Arquivo Real'}
          </PixelLinkButton>
        </div>
      )}
    </section>
  );
}

/** Concurso principal (pergaminho). */
export function MainContest({ contest }: { contest: D['primaryContest'] }) {
  const isCurrent = contest?.edital.isCurrent;
  const exam = contest?.examDate
    ? `${contest.examDate.split('-').reverse().join('/')}${contest.daysUntilExam != null && contest.daysUntilExam >= 0 ? ` · ${contest.daysUntilExam}d` : ''}`
    : 'a definir';
  return (
    <section
      aria-labelledby="concurso-principal"
      className="frame frame-parchment flex flex-col lg:col-span-4"
    >
      <div id="concurso-principal" className="-mt-1 mb-3">
        <Ribbon icon="temple">Concurso principal</Ribbon>
      </div>
      {!contest ? (
        <div className="flex flex-1 flex-col items-start gap-2">
          <p className="font-display text-xl font-bold">Nenhum concurso definido</p>
          <p className="text-sm text-ink-soft">Cadastre o concurso e o cargo que você quer conquistar.</p>
          <PixelLinkButton to="/app/concursos/novo" icon="flag" className="mt-auto">
            Cadastrar concurso
          </PixelLinkButton>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center border-2 border-outline bg-gold shadow-[inset_0_0_0_3px_var(--color-blue-dark)]">
              <PixelIcon name="temple" size={40} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-2xl leading-tight font-bold">{contest.agency}</p>
              <p className="font-semibold">{contest.positionName}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <dl className="min-w-[200px] flex-1 border-2 border-parchment-3 bg-[#fbf3de] text-sm">
              {[
                [
                  'scroll',
                  'Edital',
                  isCurrent == null ? 'não importado' : isCurrent ? 'vigente' : 'anterior',
                ],
                ['temple', 'Banca', contest.boardName ?? 'a definir'],
                ['calendar', 'Prova', exam],
              ].map(([icon, k, v]) => (
                <div
                  key={k}
                  className="flex items-center gap-2 border-b border-parchment-3 px-2 py-1 last:border-b-0"
                >
                  <PixelIcon name={icon as IconName} size={18} />
                  <dt className="font-bold">{k}:</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <PixelLinkButton to="/app/concursos" variant="secondary" icon="arrowright">
              Ver concurso
            </PixelLinkButton>
          </div>
        </>
      )}
    </section>
  );
}

function StatTile({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  return (
    <li className="frame frame-sm frame-gold-night flex items-center gap-3 text-parchment lg:col-span-3">
      <PixelIcon name={icon} size={44} className="shrink-0" />
      <span className="min-w-0">
        <span className="block font-display text-xl leading-tight font-bold text-shadow-pixel">{value}</span>
        <span className="block text-sm text-muted">{label}</span>
      </span>
    </li>
  );
}

/** Os quatro indicadores da linha do meio (dados reais; ausência ≠ zero). */
export function StatRow({ d }: { d: D }) {
  const lc = d.performance.lessonsCompleted;
  const done = (d.performance.last7Days ?? []).reduce((a, x) => a + x.minutes, 0);
  const planned = d.availability?.weeklyMinutes ?? 0;
  const acc = d.performance.accuracy;
  return (
    <ul
      className="grid gap-3 sm:grid-cols-2 lg:col-span-12 lg:grid-cols-12"
      aria-label="Indicadores da jornada"
    >
      <StatTile
        icon="swords"
        value={`${d.hero.xp.toLocaleString('pt-BR')} XP`}
        label="Experiência acumulada"
      />
      <StatTile
        icon="openbook"
        value={`${lc?.done ?? 0} aula${lc?.done === 1 ? '' : 's'} concluída${lc?.done === 1 ? '' : 's'}`}
        label={lc ? `de ${lc.total} no curso ativo` : 'No curso ativo'}
      />
      <StatTile
        icon="hourglass"
        value={`${hours(done)} / ${hours(planned)}`}
        label="Nesta semana (realizado/planejado)"
      />
      <StatTile
        icon="target"
        value={
          acc && acc.answered ? `${Math.round((acc.correct / acc.answered) * 100)}% de acertos` : 'Acertos'
        }
        label={
          acc && acc.answered ? `${acc.correct} de ${acc.answered} questões` : 'Sem questões respondidas'
        }
      />
    </ul>
  );
}

/** Mapa das Disciplinas: barra de aulas concluídas por disciplina. */
export function SubjectsMap({ c }: { c: D['campaign'] }) {
  return (
    <section aria-labelledby="mapa-disciplinas" className="frame frame-parchment lg:col-span-8">
      <div className="-mt-1 mb-2 flex items-center justify-between gap-2">
        <span id="mapa-disciplinas">
          <Ribbon tone="blue" icon="books">
            Mapa das Disciplinas
          </Ribbon>
        </span>
        <Link to="/app/academia" className="flex items-center gap-1 font-display text-sm font-bold underline">
          Academia <PixelIcon name="arrowright" size={14} />
        </Link>
      </div>
      {c.subjects.length === 0 ? (
        <p className="py-4 text-sm text-ink-soft">
          As disciplinas aparecem aqui quando o edital for aprovado no Arquivo Real.
        </p>
      ) : (
        <ul>
          {c.subjects.map((s) => {
            const pct = s.lessons ? s.lessonsDone / s.lessons : 0;
            return (
              <li
                key={s.id}
                className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-3 border-b border-parchment-3 py-1.5 last:border-b-0 sm:grid-cols-[28px_minmax(0,1fr)_minmax(120px,280px)_96px]"
              >
                <PixelIcon name={subjectIcon(s.name)} size={26} />
                <Link
                  to={`/app/academia/${s.id}`}
                  className="truncate font-display font-bold hover:underline"
                >
                  {s.name}
                </Link>
                <span
                  className="col-start-2 h-4 overflow-hidden rounded-full border-2 border-outline/50 bg-[#e6dfcd] sm:col-start-auto"
                  role="img"
                  aria-label={
                    s.structured ? `${s.lessonsDone} de ${s.lessons} aulas concluídas` : 'Curso a estruturar'
                  }
                >
                  <span className="block h-full rounded-full bg-emerald" style={{ width: `${pct * 100}%` }} />
                </span>
                <span className="col-start-2 text-sm font-bold sm:col-start-auto sm:text-right">
                  {s.structured ? `${s.lessonsDone}/${s.lessons} aulas` : 'A estruturar'}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Missões de hoje (missões diárias reais; as de preparação entram enquanto pendentes). */
export function TodayMissions({
  daily,
  setup,
}: {
  daily: MissionDto[] | undefined;
  setup: D['setupMissions'];
}) {
  const items: Array<{
    key: string;
    title: string;
    done: boolean;
    icon: IconName;
    href: string | null;
    detail?: string;
  }> = [
    ...setup
      .filter((m) => !m.done && m.available)
      .slice(0, 2)
      .map((m) => ({
        key: `s-${m.id}`,
        title: m.title,
        done: false,
        icon: 'flag' as IconName,
        href: m.href,
      })),
    ...(daily ?? []).map((m) => ({
      key: m.code,
      title: m.title,
      done: m.done,
      icon: m.icon as IconName,
      href: m.href,
      detail: m.goal > 1 ? `${Math.min(m.progress, m.goal)}/${m.goal}` : undefined,
    })),
  ].slice(0, 5);
  return (
    <section aria-labelledby="missoes-hoje" className="frame frame-parchment flex flex-col lg:col-span-4">
      <div id="missoes-hoje" className="-mt-1 mb-2">
        <Ribbon tone="blue" icon="scroll">
          Missões de hoje
        </Ribbon>
      </div>
      {items.length === 0 ? (
        <p className="py-3 text-sm text-ink-soft">As missões do dia aparecem aqui.</p>
      ) : (
        <ul className="border-2 border-parchment-3 bg-[#fbf3de]">
          {items.map((m) => {
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center border-2 border-outline',
                    m.done ? 'bg-emerald' : 'bg-[#fffaf0]',
                  )}
                >
                  {m.done ? <PixelIcon name="check" size={16} /> : null}
                </span>
                <PixelIcon name={m.icon} size={26} className="shrink-0" />
                <span
                  className={cn(
                    'min-w-0 flex-1 font-semibold leading-tight',
                    m.done && 'text-ink-soft line-through',
                  )}
                >
                  {m.title}
                </span>
                {m.detail ? <span className="text-xs font-bold">{m.detail}</span> : null}
                <span className="sr-only">{m.done ? '(concluída)' : '(pendente)'}</span>
              </>
            );
            return (
              <li key={m.key} className="border-b border-parchment-3 last:border-b-0">
                {m.href ? (
                  <Link to={m.href} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gold/20">
                    {content}
                  </Link>
                ) : (
                  <div className="flex items-center gap-2 px-2 py-1.5">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-auto pt-3">
        <PixelLinkButton to="/app/hoje" icon="calendar" size="lg" full>
          Ver meu dia
        </PixelLinkButton>
      </div>
    </section>
  );
}

/** Semana de estudos: realizado (verde) sobre planejado (roxo), por dia. */
export function StudyWeek({
  availability,
  last7,
}: {
  availability: D['availability'];
  last7: D['performance']['last7Days'];
}) {
  const done = new Map<number, number>();
  for (const x of last7 ?? []) {
    const [y, mo, da] = x.date.split('-').map(Number) as [number, number, number];
    done.set(new Date(Date.UTC(y, mo - 1, da)).getUTCDay(), x.minutes);
  }
  const planned = availability?.minutesByWeekday ?? [0, 0, 0, 0, 0, 0, 0];
  const max = Math.max(60, ...planned, ...done.values());
  return (
    <section aria-labelledby="semana-estudos" className="frame frame-gold-night text-parchment lg:col-span-4">
      <NightHeader
        icon="calendar"
        extra={
          <span className="flex items-center gap-2 text-xs">
            <span className="inline-block h-3 w-3 border border-outline bg-emerald" /> Realizado
            <span className="inline-block h-3 w-3 border border-outline bg-violet" /> Planejado
          </span>
        }
      >
        <span id="semana-estudos">Semana de estudos</span>
      </NightHeader>
      {!availability ? (
        <p className="text-sm text-muted">
          Informe sua disponibilidade em{' '}
          <Link to="/app/configuracoes" className="underline">
            Configurações
          </Link>
          .
        </p>
      ) : (
        <ol className="grid grid-cols-7 gap-1 text-center" aria-label="Horas realizadas e planejadas por dia">
          {WEEK_ORDER.map((wd) => {
            const p = planned[wd] ?? 0;
            const r = done.get(wd) ?? 0;
            return (
              <li
                key={wd}
                className="flex flex-col items-center gap-1"
                aria-label={`${WEEK_LABEL[wd]}: ${hours(r)} realizadas de ${hours(p)} planejadas`}
              >
                <span className="font-display text-sm font-bold">{WEEK_LABEL[wd]}</span>
                <span className="text-xs">{hours(r)}</span>
                <span className="relative flex h-16 w-full max-w-[34px] items-end border-2 border-outline bg-night">
                  <span className="w-full bg-violet" style={{ height: `${(p / max) * 100}%` }} />
                  <span
                    className="absolute inset-x-0 bottom-0 bg-emerald"
                    style={{ height: `${(r / max) * 100}%` }}
                  />
                </span>
                <span className="text-xs text-muted">{p ? hours(p) : 'folga'}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** Ritmo do Herói: sequência e XP dos últimos 7 dias. */
export function HeroRhythm({ c }: { c: D['campaign'] }) {
  const week = c.xpByDay.reduce((a, x) => a + x.xp, 0);
  const max = Math.max(50, ...c.xpByDay.map((x) => x.xp));
  return (
    <section aria-labelledby="ritmo-heroi" className="frame frame-gold-night text-parchment lg:col-span-3">
      <NightHeader icon="chart">
        <span id="ritmo-heroi">Ritmo do Herói</span>
      </NightHeader>
      {week === 0 && c.streak === 0 ? (
        <div className="flex items-center gap-3 py-2">
          <PixelIcon name="hourglass" size={56} className="shrink-0" />
          <p>
            <strong className="block font-display text-lg">Sem registros ainda</strong>
            <span className="text-sm text-muted">
              Conclua sua primeira atividade para acompanhar seu ritmo aqui.
            </span>
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <span className="flex flex-col items-center border-2 border-gold-dark bg-night px-2 py-1">
            <PixelIcon
              name="flame"
              size={32}
              className={c.streak ? 'anim-flicker' : 'opacity-50 grayscale'}
            />
            <span className="font-display text-xl font-bold text-gold">{c.streak}</span>
            <span className="text-[0.65rem]">dia(s) seguidos</span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex justify-between text-xs">
              XP em 7 dias <strong className="text-gold">{week}</strong>
            </p>
            <ol className="mt-1 flex h-16 items-end gap-0.5" aria-label="XP por dia">
              {c.xpByDay.map((x) => (
                <li
                  key={x.date}
                  className="flex-1"
                  title={`${x.date.split('-').reverse().join('/')}: ${x.xp} XP`}
                >
                  <span
                    className={cn('block w-full border border-outline', x.xp ? 'bg-gold' : 'bg-surface-3')}
                    style={{ height: `${Math.max(4, (x.xp / max) * 60)}px` }}
                  />
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs text-muted">Descanso não quebra seu progresso.</p>
    </section>
  );
}

/** Conquistas recentes (baú quando ainda não há nenhuma). */
export function RecentAchievements({ items }: { items: D['achievements'] }) {
  return (
    <section
      aria-labelledby="conquistas-recentes"
      className="frame frame-gold-night text-parchment lg:col-span-3"
    >
      <NightHeader icon="trophy">
        <span id="conquistas-recentes">Conquistas recentes</span>
      </NightHeader>
      {items.length === 0 ? (
        <div className="flex items-center gap-3 py-1">
          <PixelIcon name="chest" size={64} className="shrink-0" />
          <p>
            <strong className="block font-display text-lg leading-tight">Seu legado está começando.</strong>
            <span className="text-sm text-muted">
              Conclua aulas, avaliações e missões para desbloquear conquistas.
            </span>
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {items.slice(0, 3).map((a) => (
            <li
              key={a.code}
              className="flex items-center gap-2 border-2 border-gold-dark/60 bg-night px-2 py-1"
            >
              <PixelIcon name="trophy" size={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display font-bold">{a.title}</span>
                <span className="block text-xs text-muted">
                  {new Date(a.earnedAt).toLocaleDateString('pt-BR')}
                </span>
              </span>
            </li>
          ))}
          <li>
            <Link to="/app/conquistas" className="text-sm underline">
              Ver todas
            </Link>
          </li>
        </ul>
      )}
    </section>
  );
}

/** Cartão do Oráculo (mago) que leva ao tutor. */
export function OracleCard() {
  return (
    <Link
      to="/app/oraculo"
      className="frame frame-violet group flex items-center gap-3 text-parchment hover:brightness-110 lg:col-span-2 lg:flex-col lg:justify-center lg:text-center"
      aria-label="Oráculo IA: tire dúvidas, revise conteúdos e peça explicações"
    >
      <OracleSprite scale={3} />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-xl font-bold text-gold text-shadow-pixel">Oráculo IA</span>
        <span className="block text-sm leading-snug">Tire dúvidas, revise conteúdos e peça explicações.</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 font-display text-sm font-bold text-gold">
        <span className="hidden lg:inline">Consultar</span>
        <PixelIcon name="arrowright" size={20} className="transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}
