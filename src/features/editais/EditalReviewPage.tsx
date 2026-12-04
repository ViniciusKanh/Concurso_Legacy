import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EditalDetailDto } from '@shared/api';
import type { EditalExtraction } from '@shared/schemas/edital';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { Checkbox, Input } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { EditalTimeline } from './EditalTimeline';
import { editalKeys, extractEdital, fmtBytes, fmtDate } from './upload';

type Field = EditalExtraction['agency'];
type MetaKey =
  | 'agency'
  | 'board'
  | 'editalNumber'
  | 'year'
  | 'publicationDate'
  | 'registrationStart'
  | 'registrationEnd'
  | 'examDate';
const META: Array<{ key: MetaKey; label: string; kind: 'text' | 'date' | 'number' }> = [
  { key: 'agency', label: 'Órgão', kind: 'text' },
  { key: 'board', label: 'Banca', kind: 'text' },
  { key: 'editalNumber', label: 'Nº do edital', kind: 'text' },
  { key: 'year', label: 'Ano', kind: 'number' },
  { key: 'publicationDate', label: 'Publicação', kind: 'date' },
  { key: 'registrationStart', label: 'Inscrições — início', kind: 'date' },
  { key: 'registrationEnd', label: 'Inscrições — fim', kind: 'date' },
  { key: 'examDate', label: 'Data da prova', kind: 'date' },
];

/** Selo de página física do PDF com o trecho que comprova o valor (dica ao passar o mouse/foco). */
function PageBadge({ page, excerpt }: { page: number | null; excerpt?: string | null }) {
  if (!page) return <span className="text-[0.7rem] text-ink-soft">sem página</span>;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-0.5 border-2 border-outline bg-blue-dark px-1 text-[0.7rem] font-bold text-parchment"
      title={excerpt ? `“${excerpt}”` : undefined}
      tabIndex={excerpt ? 0 : undefined}
      aria-label={`Página ${page} do PDF${excerpt ? `: ${excerpt}` : ''}`}
    >
      <PixelIcon name="scroll" size={12} /> p. {page}
    </span>
  );
}

function bestPosition(ext: EditalExtraction, hint: string | null): number {
  const h = (hint ?? '').toLowerCase();
  const withSubjects = ext.positions.map((p, i) => ({ p, i })).filter((x) => x.p.subjects.length);
  const match = withSubjects.find((x) => h && x.p.name.toLowerCase().includes(h.split('—')[0]!.trim()));
  return (match ?? withSubjects[0] ?? { i: 0 }).i;
}

function Review({ detail }: { detail: EditalDetailDto }) {
  const qc = useQueryClient();
  const toast = useToast();
  const approved = detail.status === 'approved';
  const [draft, setDraft] = useState<EditalExtraction>(() => structuredClone(detail.extraction!));
  const [dirty, setDirty] = useState(false);
  const [posIdx, setPosIdx] = useState(
    () => detail.approvedPositionIndex ?? bestPosition(detail.extraction!, detail.positionHint),
  );
  const [openSubject, setOpenSubject] = useState<number | null>(0);
  const [confirm, setConfirm] = useState(false);
  const [applyToContest, setApplyToContest] = useState(true);
  const pos = draft.positions[posIdx];
  const topicsCount = pos?.subjects.reduce((a, s) => a + s.topics.length, 0) ?? 0;

  const edit = (fn: (d: EditalExtraction) => void) => {
    setDraft((cur) => {
      const next = structuredClone(cur);
      fn(next);
      return next;
    });
    setDirty(true);
  };
  const setMeta = (key: MetaKey, value: string) =>
    edit((d) => {
      const f = d[key] as Field;
      (f as { value: unknown }).value = value === '' ? null : key === 'year' ? Number(value) || null : value;
    });

  const refresh = (d: EditalDetailDto) => {
    qc.setQueryData(editalKeys.one(d.id), d);
    void qc.invalidateQueries({ queryKey: editalKeys.list });
  };
  const save = useMutation({
    mutationFn: () =>
      api<EditalDetailDto>(`/api/editais/${detail.id}/review`, { method: 'PUT', body: draft }),
    onSuccess: (d) => {
      refresh(d);
      setDirty(false);
      toast.push('success', 'Conferência salva.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const kind = useMutation({
    mutationFn: (isCurrent: boolean) =>
      api<EditalDetailDto>(`/api/editais/${detail.id}/kind`, { method: 'PUT', body: { isCurrent } }),
    onSuccess: refresh,
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const approve = useMutation({
    mutationFn: async () => {
      if (dirty) await api(`/api/editais/${detail.id}/review`, { method: 'PUT', body: draft });
      return api<EditalDetailDto>(`/api/editais/${detail.id}/approve`, {
        body: { positionIndex: posIdx, applyToContest },
      });
    },
    onSuccess: (d) => {
      refresh(d);
      setDirty(false);
      setConfirm(false);
      void qc.invalidateQueries({ queryKey: keys.dashboard });
      void qc.invalidateQueries({ queryKey: keys.contests });
      void qc.invalidateQueries({ queryKey: editalKeys.syllabus });
      toast.push('success', 'Programa aprovado! Ele agora alimenta a Árvore, o Planejador e o Oráculo.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const reread = useMutation({
    mutationFn: () => extractEdital(detail.id),
    onSuccess: (d) => {
      refresh(d);
      if (d.extraction) {
        setDraft(structuredClone(d.extraction));
        setDirty(false);
      }
      toast.push(
        d.status === 'review' ? 'success' : 'error',
        d.status === 'review' ? 'Edital lido novamente.' : (d.error ?? 'Falhou.'),
      );
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const examForContest = pos?.examDate.value ?? draft.examDate.value;

  return (
    <div className="flex flex-col gap-4">
      <PixelPanel variant="gold" bodyClassName="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-display text-xl font-bold text-gold">
              <PixelIcon name="scroll" size={24} /> <span className="truncate">{detail.fileName}</span>
            </p>
            <p className="text-sm text-muted">
              {detail.contestLabel} · {fmtBytes(detail.sizeBytes)} · lido por {detail.model ?? '—'}
              {detail.sourceUrl ? (
                <>
                  {' '}
                  ·{' '}
                  <a
                    href={detail.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="underline"
                  >
                    abrir original
                  </a>
                </>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {approved ? (
              <StatusBadge tone={detail.isCurrent ? 'success' : 'future'}>
                {detail.isCurrent ? 'Edital vigente' : 'Edital anterior (referência)'}
              </StatusBadge>
            ) : (
              <div
                role="radiogroup"
                aria-label="Tipo de edital"
                className="flex overflow-hidden border-2 border-outline"
              >
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    role="radio"
                    aria-checked={detail.isCurrent === v}
                    onClick={() => kind.mutate(v)}
                    disabled={kind.isPending}
                    className={cn(
                      'px-3 py-1.5 font-display text-sm font-bold',
                      detail.isCurrent === v
                        ? 'bg-gold text-ink'
                        : 'bg-surface text-parchment hover:bg-surface-2',
                    )}
                  >
                    {v ? 'Vigente' : 'Anterior'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="max-w-2xl">
          <EditalTimeline status={detail.status} onDark />
        </div>
        {!detail.isCurrent ? (
          <p className="flex items-start gap-2 text-sm text-parchment">
            <PixelIcon name="info" size={18} className="mt-0.5 shrink-0" /> Edital anterior: o programa vira a
            base dos seus estudos, mas a data da prova dele não é usada no planejamento. Quando o novo edital
            sair, importe-o como vigente.
          </p>
        ) : null}
      </PixelPanel>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="flex flex-col gap-4">
          <ParchmentCard title="Dados gerais" icon="temple" ribbon="blue">
            <div className="grid gap-2 sm:grid-cols-2">
              {META.map((m) => {
                const f = draft[m.key] as Field;
                const value = f.value === null || f.value === undefined ? '' : String(f.value);
                return (
                  <label key={m.key} className="flex flex-col gap-0.5">
                    <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                      {m.label} <PageBadge page={f.page} excerpt={f.excerpt} />
                    </span>
                    <Input
                      type={m.kind === 'date' ? 'date' : m.kind === 'number' ? 'number' : 'text'}
                      value={value}
                      onChange={(e) => setMeta(m.key, e.target.value)}
                      disabled={approved}
                      className={cn(!value && 'border-dashed')}
                    />
                  </label>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-ink-soft">
              “p. N” é a página do PDF em que a informação aparece (passe o mouse para ver o trecho). Campos
              vazios não foram encontrados no documento.
            </p>
          </ParchmentCard>

          {draft.warnings.length ? (
            <ParchmentCard title="Avisos do Escriba" icon="warning" ribbon="ruby">
              <ul className="flex flex-col gap-1.5 text-sm">
                {draft.warnings.map((w, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <PixelIcon name="warning" size={16} className="mt-0.5 shrink-0" /> {w}
                  </li>
                ))}
              </ul>
            </ParchmentCard>
          ) : null}

          <ParchmentCard title="Regras da prova" icon="swords" ribbon="violet">
            {draft.rules.length ? (
              <ul className="flex flex-col gap-1.5 text-sm">
                {draft.rules.map((r, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-2 border-b border-parchment-3 pb-1"
                  >
                    <span>
                      <strong>{r.label}:</strong> {r.value}
                    </span>
                    <PageBadge page={r.page} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">Nenhuma regra de prova identificada.</p>
            )}
          </ParchmentCard>

          <ParchmentCard
            title={`Cargos do edital (${draft.positions.length})`}
            icon="helmet"
            ribbon="emerald"
          >
            {draft.positions.length === 0 ? (
              <p className="text-sm">
                Nenhum cargo identificado. Leia novamente informando o cargo de interesse.
              </p>
            ) : (
              <ul
                className="flex max-h-[320px] flex-col gap-1.5 overflow-y-auto pr-1"
                role="radiogroup"
                aria-label="Cargo a aprovar"
              >
                {draft.positions.map((p, i) => (
                  <li key={i}>
                    <label
                      className={cn(
                        'flex cursor-pointer items-start gap-2 border-2 p-2',
                        posIdx === i
                          ? 'border-gold-dark bg-[#fff1c9]'
                          : 'border-parchment-3 bg-paper-soft hover:border-gold-dark',
                        approved && 'cursor-default',
                      )}
                    >
                      <input
                        type="radio"
                        name="pos"
                        className="mt-1 accent-[var(--color-gold-dark)]"
                        checked={posIdx === i}
                        onChange={() => {
                          setPosIdx(i);
                          setOpenSubject(0);
                        }}
                        disabled={approved}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block text-xs text-ink-soft">
                          {[
                            p.vacancies && `Vagas: ${p.vacancies}`,
                            p.salary,
                            `${p.subjects.length} disciplina(s)`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <PageBadge page={p.page} />
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </ParchmentCard>
        </div>

        <ParchmentCard
          title={pos ? `Conteúdo programático — ${pos.name}` : 'Conteúdo programático'}
          icon="books"
          ribbon="violet"
          action={
            pos ? (
              <StatusBadge tone="ai">
                {pos.subjects.length} disciplinas · {topicsCount} tópicos
              </StatusBadge>
            ) : null
          }
        >
          {!pos || pos.subjects.length === 0 ? (
            <EmptyState
              tone="parchment"
              icon="books"
              title="Sem conteúdo programático para este cargo"
              description="O Escriba detalha só o cargo de interesse. Escolha outro cargo ou leia novamente."
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {pos.subjects.map((s, si) => {
                const open = openSubject === si;
                return (
                  <li key={si} className="border-2 border-parchment-3 bg-paper-soft">
                    <div className="flex items-center gap-2 p-2">
                      <button
                        type="button"
                        onClick={() => setOpenSubject(open ? null : si)}
                        aria-expanded={open}
                        aria-label={`${open ? 'Recolher' : 'Expandir'} ${s.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-outline bg-surface text-parchment"
                      >
                        {open ? '−' : '+'}
                      </button>
                      {approved ? (
                        <span className="flex-1 font-display font-bold">{s.name}</span>
                      ) : (
                        <Input
                          value={s.name}
                          aria-label="Nome da disciplina"
                          className="min-h-[36px] flex-1 font-semibold"
                          onChange={(e) =>
                            edit((d) => void (d.positions[posIdx]!.subjects[si]!.name = e.target.value))
                          }
                        />
                      )}
                      <span className="hidden text-xs text-ink-soft sm:inline">
                        {s.questions != null ? `${s.questions} questões` : ''}
                        {s.weight != null ? ` · peso ${s.weight}` : ''}
                      </span>
                      <StatusBadge tone="info">{s.topics.length}</StatusBadge>
                      <PageBadge page={s.page} />
                      {!approved ? (
                        <button
                          type="button"
                          className="px-1 opacity-60 hover:opacity-100"
                          aria-label={`Remover disciplina ${s.name}`}
                          onClick={() => edit((d) => void d.positions[posIdx]!.subjects.splice(si, 1))}
                        >
                          <PixelIcon name="close" size={16} />
                        </button>
                      ) : null}
                    </div>
                    {open ? (
                      <ol className="flex flex-col gap-1 border-t-2 border-parchment-3 p-2 pl-4">
                        {s.topics.map((t, ti) => (
                          <li key={ti} className="flex items-center gap-2">
                            <span className="w-6 shrink-0 text-right text-xs text-ink-soft">{ti + 1}.</span>
                            {approved ? (
                              <span className="flex-1 text-sm">{t.label}</span>
                            ) : (
                              <Input
                                value={t.label}
                                aria-label={`Tópico ${ti + 1}`}
                                className="min-h-[34px] flex-1 text-sm"
                                onChange={(e) =>
                                  edit(
                                    (d) =>
                                      void (d.positions[posIdx]!.subjects[si]!.topics[ti]!.label =
                                        e.target.value),
                                  )
                                }
                              />
                            )}
                            <PageBadge page={t.page} />
                            {!approved ? (
                              <button
                                type="button"
                                className="px-1 opacity-60 hover:opacity-100"
                                aria-label={`Remover tópico ${t.label}`}
                                onClick={() =>
                                  edit((d) => void d.positions[posIdx]!.subjects[si]!.topics.splice(ti, 1))
                                }
                              >
                                <PixelIcon name="close" size={14} />
                              </button>
                            ) : null}
                          </li>
                        ))}
                        {!approved ? (
                          <li>
                            <PixelButton
                              size="sm"
                              variant="ghost"
                              icon="quill"
                              onClick={() =>
                                edit(
                                  (d) =>
                                    void d.positions[posIdx]!.subjects[si]!.topics.push({
                                      label: 'Novo tópico',
                                      page: null,
                                    }),
                                )
                              }
                            >
                              Adicionar tópico
                            </PixelButton>
                          </li>
                        ) : null}
                      </ol>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {!approved && pos ? (
            <div className="mt-2">
              <PixelButton
                size="sm"
                variant="ghost"
                icon="books"
                onClick={() => {
                  edit(
                    (d) =>
                      void d.positions[posIdx]!.subjects.push({
                        name: 'Nova disciplina',
                        page: null,
                        weight: null,
                        questions: null,
                        topics: [],
                      }),
                  );
                  setOpenSubject(pos.subjects.length);
                }}
              >
                Adicionar disciplina
              </PixelButton>
            </div>
          ) : null}
        </ParchmentCard>
      </div>

      <div className="sticky bottom-[64px] z-20 flex flex-wrap items-center justify-end gap-2 border-4 border-outline bg-night/95 p-2 lg:bottom-2">
        {approved ? (
          <>
            <p className="mr-auto text-sm text-parchment">
              Aprovado em {new Date(detail.approvedAt!).toLocaleString('pt-BR')}. O programa está no seu
              cargo.
            </p>
            <PixelLinkButton to="/app/heroi/habilidades" variant="secondary" icon="tree">
              Ver na Árvore
            </PixelLinkButton>
            <PixelLinkButton to="/app/planejador" icon="calendar">
              Ir ao Planejador
            </PixelLinkButton>
          </>
        ) : (
          <>
            <p className="mr-auto text-sm text-parchment" role="status">
              {dirty ? 'Alterações não salvas.' : 'Confira os dados e aprove o programa do cargo.'}
            </p>
            <PixelButton
              variant="ghost"
              icon="wizard"
              onClick={() => reread.mutate()}
              loading={reread.isPending}
            >
              Ler novamente
            </PixelButton>
            <PixelButton
              variant="secondary"
              icon="check"
              onClick={() => save.mutate()}
              loading={save.isPending}
              disabled={!dirty}
            >
              Salvar conferência
            </PixelButton>
            <PixelButton
              icon="shield"
              onClick={() => setConfirm(true)}
              disabled={!pos || pos.subjects.length === 0}
            >
              Aprovar programa
            </PixelButton>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => approve.mutate()}
        loading={approve.isPending}
        title="Aprovar o programa?"
        confirmLabel="Aprovar"
        variant="primary"
        description={
          <div className="flex flex-col gap-2">
            <p>
              <strong>{pos?.name}</strong>: {pos?.subjects.length} disciplinas e {topicsCount} tópicos passam
              a ser o conteúdo programático do seu cargo (substitui um programa aprovado antes).
            </p>
            <Checkbox
              label={
                detail.isCurrent
                  ? `Atualizar o concurso com a banca${examForContest ? ` e a data da prova (${fmtDate(examForContest)})` : ''}`
                  : 'Atualizar o concurso com a banca (edital anterior: a data da prova não é usada)'
              }
              checked={applyToContest}
              onChange={(e) => setApplyToContest(e.target.checked)}
            />
          </div>
        }
      />
      {reread.isPending ? (
        <p className="sr-only" role="status">
          Lendo novamente…
        </p>
      ) : null}
    </div>
  );
}

/** T23 — Conferência humana da extração do edital (nada é publicado sem aprovação). */
export function EditalReviewPage() {
  const { id = '' } = useParams();
  useDocumentTitle('Conferência do edital');
  const q = useQuery({
    queryKey: editalKeys.one(id),
    queryFn: () => api<EditalDetailDto>(`/api/editais/${encodeURIComponent(id)}`),
  });
  const header = (
    <PageHeader
      icon="scroll"
      title="Conferência do edital"
      subtitle="Revise o que o Escriba leu, corrija se precisar e aprove."
      breadcrumb={[
        { label: 'Central', to: '/app' },
        { label: 'Arquivo Real', to: '/app/editais' },
        { label: 'Conferência' },
      ]}
    />
  );
  const body = useMemo(() => {
    if (q.isLoading) return <LoadingState label="Abrindo o pergaminho…" />;
    if (q.isError || !q.data)
      return (
        <PixelPanel>
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        </PixelPanel>
      );
    if (!q.data.extraction)
      return (
        <PixelPanel>
          <EmptyState
            icon="scroll"
            title="Este edital ainda não foi lido"
            description={q.data.error ?? 'Volte ao Arquivo Real e use “Ler com o Escriba”.'}
            action={
              <PixelLinkButton to="/app/editais" icon="arrowleft">
                Voltar ao Arquivo Real
              </PixelLinkButton>
            }
          />
        </PixelPanel>
      );
    return <Review key={`${q.data.id}-${q.data.updatedAt}`} detail={q.data} />;
  }, [q]);
  return (
    <>
      {header}
      {body}
    </>
  );
}
