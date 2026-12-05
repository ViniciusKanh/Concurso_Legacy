/**
 * Estúdio do curso e do concurso (D023): infográfico e mapa mental montados com dados reais
 * (estrutura do curso, programa do edital, pesos, questões e progresso). Nenhuma chamada à IA e nenhum número
 * estimado: o que não existe aparece como "—".
 */
import type { AcademiaDto, SubjectCourseDto } from '@shared/api';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { MindMap } from './studio';
import { fmtMin, pct } from './kit';

function Kpi({ icon, value, label }: { icon: IconName; value: string | number; label: string }) {
  return (
    <li className="flex items-center gap-2 border-2 border-parchment-3 bg-paper-soft p-2">
      <PixelIcon name={icon} size={30} className="shrink-0" />
      <span className="min-w-0">
        <span className="block font-display text-2xl leading-none font-bold">{value}</span>
        <span className="text-xs">{label}</span>
      </span>
    </li>
  );
}

function Bar({
  label,
  value,
  sub,
  cls = 'bg-emerald',
}: {
  label: string;
  value: number | null;
  sub?: string;
  cls?: string;
}) {
  return (
    <li>
      <p className="flex justify-between gap-2 text-sm">
        <span className="truncate font-semibold">{label}</span>
        <span className="shrink-0 font-display font-bold">{value === null ? '—' : pct(value)}</span>
      </p>
      <span className="pixel-bar mt-0.5 block h-3" aria-hidden="true">
        <span className={cls} style={{ width: `${(value ?? 0) * 100}%` }} />
      </span>
      {sub ? <p className="text-[0.7rem] text-ink-soft">{sub}</p> : null}
    </li>
  );
}

/** Infográfico + mapa mental de uma disciplina (curso). */
export function CourseOverview({ d }: { d: SubjectCourseDto }) {
  const s = d.subject;
  const lessons = d.modules.flatMap((m) => m.lessons);
  const written = lessons.filter((l) => l.status === 'ready').length;
  const evaluated = lessons.filter((l) => l.bestScore !== null);
  const avgScore = evaluated.length
    ? evaluated.reduce((a, l) => a + (l.bestScore ?? 0), 0) / evaluated.length
    : null;
  return (
    <div className="flex flex-col gap-4" data-testid="estudio-curso">
      <figure
        className="infographic border-[3px] border-outline bg-paper-soft"
        aria-label={`Infográfico do curso de ${s.name}`}
      >
        <figcaption className="bg-night p-3 text-parchment">
          <p className="font-display text-xl font-bold text-gold">Infográfico do curso · {s.name}</p>
          <p className="text-sm">
            {d.contest ? `${d.contest.agency} — ${d.contest.positionName}` : ''}
            {d.contest?.boardName ? ` · Banca ${d.contest.boardName}` : ''}
          </p>
        </figcaption>
        <ul className="grid grid-cols-2 gap-2 p-2 md:grid-cols-4">
          <Kpi icon="castle" value={d.modules.length} label="módulos" />
          <Kpi icon="books" value={lessons.length} label={`aulas (${written} escritas)`} />
          <Kpi icon="hourglass" value={fmtMin(s.totalMinutes)} label="carga planejada" />
          <Kpi icon="scroll" value={d.topics.length} label="tópicos do edital" />
          <Kpi icon="flag" value={s.editalQuestions ?? '—'} label="questões no edital" />
          <Kpi icon="scales" value={s.weight ?? '—'} label="peso no edital" />
          <Kpi icon="check" value={`${s.lessonsDone}/${lessons.length}`} label="aulas concluídas" />
          <Kpi icon="target" value={avgScore === null ? '—' : pct(avgScore)} label="média nas avaliações" />
        </ul>
        <div className="grid gap-3 border-t-2 border-outline p-2 lg:grid-cols-2">
          <section>
            <p className="mb-1 font-display font-bold">Progresso por módulo</p>
            <ul className="flex flex-col gap-1.5">
              {d.modules.map((m, i) => (
                <Bar
                  key={m.id}
                  label={`${i + 1}. ${m.title}`}
                  value={m.lessons.length ? m.progress : null}
                  sub={`${m.lessons.length} aulas · ${fmtMin(m.minutes)}`}
                />
              ))}
            </ul>
          </section>
          <section>
            <p className="mb-1 font-display font-bold">Situação das aulas</p>
            <ul className="flex flex-col gap-1.5">
              <Bar
                label="Escritas pelo Professor"
                value={lessons.length ? written / lessons.length : null}
                cls="bg-blue"
              />
              <Bar label="Concluídas" value={lessons.length ? s.lessonsDone / lessons.length : null} />
              <Bar
                label="Avaliadas"
                value={lessons.length ? evaluated.length / lessons.length : null}
                cls="bg-violet"
              />
              <Bar
                label="Acerto nas questões da disciplina"
                value={s.accuracy}
                sub={s.answered ? `${s.answered} respondidas` : 'Nenhuma questão respondida ainda'}
                cls="bg-gold"
              />
            </ul>
          </section>
        </div>
      </figure>
      <MindMap
        title="Mapa mental do curso"
        map={{
          label: s.name,
          children: d.modules.map((m) => ({
            label: m.title,
            children: m.lessons.map((l) => ({ label: `${l.done ? '✓ ' : ''}${l.title}`, children: [] })),
          })),
        }}
      />
    </div>
  );
}

/** Infográfico + mapa mental do concurso inteiro (todas as disciplinas do edital ativo). */
export function ContestOverview({ d }: { d: AcademiaDto }) {
  const subs = d.subjects;
  const totalQ = subs.reduce((a, s) => a + (s.editalQuestions ?? 0), 0);
  const lessons = subs.reduce((a, s) => a + s.lessons, 0);
  const done = subs.reduce((a, s) => a + s.lessonsDone, 0);
  const minutes = subs.reduce((a, s) => a + s.totalMinutes, 0);
  const structured = subs.filter((s) => s.status === 'ready').length;
  const tree = subs.map((s) => {
    const mods = new Map<string, string[]>();
    for (const p of d.plans.filter((x) => x.subjectId === s.id))
      mods.set(p.moduleTitle, [...(mods.get(p.moduleTitle) ?? []), `${p.done ? '✓ ' : ''}${p.title}`]);
    return {
      label: s.name,
      children: [...mods.entries()].map(([m, ls]) => ({
        label: m,
        children: ls.slice(0, 6).map((x) => ({ label: x, children: [] })),
      })),
    };
  });
  return (
    <div className="flex flex-col gap-4" data-testid="estudio-concurso">
      <figure
        className="infographic border-[3px] border-outline bg-paper-soft"
        aria-label="Infográfico do curso completo"
      >
        <figcaption className="bg-night p-3 text-parchment">
          <p className="font-display text-xl font-bold text-gold">Infográfico do curso completo</p>
          {d.contest ? (
            <p className="text-sm">
              {d.contest.agency} — {d.contest.positionName}
              {d.contest.boardName ? ` · Banca ${d.contest.boardName}` : ''}
            </p>
          ) : null}
        </figcaption>
        <ul className="grid grid-cols-2 gap-2 p-2 md:grid-cols-5">
          <Kpi icon="books" value={subs.length} label="disciplinas" />
          <Kpi icon="anvil" value={`${structured}/${subs.length}`} label="cursos estruturados" />
          <Kpi icon="openbook" value={lessons} label="aulas planejadas" />
          <Kpi icon="check" value={`${done}/${lessons}`} label="aulas concluídas" />
          <Kpi icon="hourglass" value={minutes ? fmtMin(minutes) : '—'} label="carga planejada" />
        </ul>
        <section className="border-t-2 border-outline p-2">
          <p className="mb-1 font-display font-bold">Peso no edital × seu progresso</p>
          <p className="mb-2 text-xs text-ink-soft">
            Barra dourada: fatia das questões do edital ({totalQ || '—'} no total). Barra verde: aulas
            concluídas da disciplina.
          </p>
          <ul className="flex flex-col gap-2">
            {[...subs]
              .sort((a, b) => (b.editalQuestions ?? 0) - (a.editalQuestions ?? 0))
              .map((s) => (
                <li key={s.id} className="grid gap-1 sm:grid-cols-[minmax(0,220px)_1fr]">
                  <span className="truncate text-sm font-semibold">{s.name}</span>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex items-center gap-2 text-xs">
                      <span className="pixel-bar block h-2.5 flex-1" aria-hidden="true">
                        <span
                          className="bg-gold"
                          style={{ width: `${totalQ ? ((s.editalQuestions ?? 0) / totalQ) * 100 : 0}%` }}
                        />
                      </span>
                      <span className="w-24 shrink-0">{s.editalQuestions ?? '—'} questões</span>
                    </span>
                    <span className="flex items-center gap-2 text-xs">
                      <span className="pixel-bar block h-2.5 flex-1" aria-hidden="true">
                        <span className="bg-emerald" style={{ width: `${(s.progress ?? 0) * 100}%` }} />
                      </span>
                      <span className="w-24 shrink-0">
                        {s.progress === null ? 'sem curso' : `${pct(s.progress)} feito`}
                      </span>
                    </span>
                  </span>
                </li>
              ))}
          </ul>
        </section>
      </figure>
      <MindMap
        title="Mapa mental do concurso"
        map={{ label: d.contest ? `${d.contest.agency}` : 'Concurso', children: tree }}
      />
    </div>
  );
}
