import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary, EditalDetailDto, EditalSummaryDto, PastExamDto } from '@shared/api';
import { useBoard } from '@/lib/academia';
import { useSyllabus } from '@/lib/syllabus';
import { api, errorMessage } from '@/lib/api';
import { keys, useDashboard } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState, Skeleton, useToast } from '@/components/ui/Feedback';
import { FormField, Input, Select } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { ConfirmDialog, Modal } from '@/components/ui/Overlay';
import { BoardTitle, Kpi, PillTabs } from '@/components/ui/Board';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';
import { EditalTimeline } from './EditalTimeline';
import { editalKeys, extractEdital, fmtBytes, uploadEdital, validatePdf } from './upload';

const STATUS_LABEL: Record<
  EditalSummaryDto['status'],
  [string, 'success' | 'info' | 'warning' | 'danger' | 'future' | 'ai']
> = {
  uploading: ['Envio incompleto', 'warning'],
  ready: ['Pronto para leitura', 'info'],
  extracting: ['Escriba lendo…', 'ai'],
  review: ['Aguardando conferência', 'warning'],
  approved: ['Aprovado', 'success'],
  failed: ['Falhou', 'danger'],
  canceled: ['Cancelado', 'future'],
};

/** Cronômetro real do tempo decorrido (a leitura não tem porcentagem; não simulamos progresso). */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <span className="font-display tabular-nums">
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
    </span>
  );
}

type Phase =
  | { kind: 'idle' }
  | { kind: 'uploading'; sent: number; total: number }
  | { kind: 'downloading' }
  | { kind: 'reading'; since: number };

function ImportPanel({ contests }: { contests: ContestSummary[] }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const active = contests.filter((c) => c.status === 'active');
  const [positionId, setPositionId] = useState(
    () => (active.find((c) => c.isPrimary) ?? active[0])?.positionId ?? '',
  );
  const selected = active.find((c) => c.positionId === positionId) ?? null;
  const [mode, setMode] = useState<'file' | 'link'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [isCurrent, setIsCurrent] = useState<boolean | null>(null);
  const [hint, setHint] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [dragging, setDragging] = useState(false);
  const busy = phase.kind !== 'idle';

  const pick = (f: File | null | undefined) => {
    if (!f) return;
    const msg = validatePdf(f);
    setError(msg);
    setFile(msg ? null : f);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const finish = async (edital: EditalSummaryDto) => {
    qc.invalidateQueries({ queryKey: editalKeys.list });
    setPhase({ kind: 'reading', since: Date.now() });
    let detail: EditalDetailDto;
    try {
      detail = await extractEdital(edital.id);
    } finally {
      setPhase({ kind: 'idle' });
      qc.invalidateQueries({ queryKey: editalKeys.list });
    }
    if (detail.status === 'review') {
      toast.push('success', 'Leitura concluída! Confira os dados extraídos.');
      navigate(`/app/editais/${detail.id}`);
    } else {
      toast.push('error', detail.error ?? 'A leitura falhou. Você pode tentar de novo.');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selected) return setError('Escolha o concurso e o cargo.');
    if (isCurrent === null) return setError('Diga se o edital é vigente ou anterior.');
    const positionHint = hint.trim() || selected.positionName;
    try {
      if (mode === 'file') {
        if (!file) return setError('Escolha o PDF do edital.');
        setPhase({ kind: 'uploading', sent: 0, total: file.size });
        const ready = await uploadEdital(file, { positionId, isCurrent, positionHint }, (sent, total) =>
          setPhase({ kind: 'uploading', sent, total }),
        );
        await finish(ready);
      } else {
        if (!/^https?:\/\//i.test(url.trim()))
          return setError('Cole o link do PDF do edital (começando com https://).');
        setPhase({ kind: 'downloading' });
        const ready = await api<EditalSummaryDto>('/api/editais/link', {
          body: { positionId, url: url.trim(), isCurrent, positionHint },
        });
        await finish(ready);
      }
      setFile(null);
      setUrl('');
    } catch (err) {
      setPhase({ kind: 'idle' });
      setError(errorMessage(err));
      qc.invalidateQueries({ queryKey: editalKeys.list });
    }
  };

  if (active.length === 0) {
    return (
      <ParchmentCard title="Importar edital" icon="scroll">
        <EmptyState
          tone="parchment"
          icon="flag"
          title="Cadastre um concurso primeiro"
          description="O edital é ligado ao concurso e ao cargo que você quer conquistar."
          action={
            <PixelLinkButton to="/app/concursos/novo" icon="flag">
              Cadastrar concurso
            </PixelLinkButton>
          }
        />
      </ParchmentCard>
    );
  }

  return (
    <ParchmentCard title="Importar edital" icon="scroll" ribbon="blue">
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate aria-busy={busy}>
        <FormField label="Concurso e cargo" required>
          {({ id }) => (
            <Select
              id={id}
              value={positionId}
              onChange={(e) => setPositionId(e.target.value)}
              disabled={busy}
            >
              {active.map((c) => (
                <option key={c.positionId} value={c.positionId}>
                  {c.agency} — {c.positionName}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 font-semibold">
            Este edital é… <span className="text-ruby-dark">*</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              {
                v: true,
                icon: 'flag' as const,
                t: 'Vigente',
                d: 'Concurso aberto ou com prova marcada. A data da prova entra no seu planejamento.',
              },
              {
                v: false,
                icon: 'books' as const,
                t: 'Anterior',
                d: 'Edital passado, para estudar enquanto o novo não sai. A data da prova fica em aberto.',
              },
            ].map((o) => (
              <label
                key={String(o.v)}
                className={cn(
                  'flex cursor-pointer gap-2 border-2 p-2 transition-colors',
                  isCurrent === o.v
                    ? 'border-gold-dark bg-[#fff1c9] shadow-[3px_3px_0_var(--color-outline)]'
                    : 'border-parchment-3 bg-paper-soft hover:border-gold-dark',
                )}
              >
                <input
                  type="radio"
                  name="isCurrent"
                  className="mt-1 accent-[var(--color-gold-dark)]"
                  checked={isCurrent === o.v}
                  onChange={() => setIsCurrent(o.v)}
                  disabled={busy}
                />
                <span>
                  <span className="flex items-center gap-1 font-display font-bold">
                    <PixelIcon name={o.icon} size={18} /> {o.t}
                  </span>
                  <span className="block text-xs text-ink-soft">{o.d}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div role="tablist" aria-label="Origem do edital" className="grid grid-cols-2 gap-1">
          {(['file', 'link'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              disabled={busy}
              className={cn(
                'flex min-h-[40px] items-center justify-center gap-2 border-2 border-outline font-display font-bold',
                mode === m ? 'bg-gold text-ink' : 'bg-surface text-parchment hover:bg-surface-2',
              )}
            >
              <PixelIcon name={m === 'file' ? 'scroll' : 'map'} size={18} />{' '}
              {m === 'file' ? 'Arquivo PDF' : 'Link oficial'}
            </button>
          ))}
        </div>

        {mode === 'file' ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'flex flex-col items-center gap-2 border-4 border-dashed px-3 py-5 text-center',
              dragging ? 'border-gold-dark bg-[#fff1c9]' : 'border-parchment-3 bg-paper-soft',
            )}
          >
            <PixelIcon name="scroll" size={40} />
            {file ? (
              <p className="font-semibold">
                {file.name} <span className="text-ink-soft">({fmtBytes(file.size)})</span>
              </p>
            ) : (
              <p className="text-sm text-ink-soft">
                Arraste o PDF do edital para cá ou escolha no computador (até 30 MB).
              </p>
            )}
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label="Escolher PDF do edital"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <PixelButton
              size="sm"
              variant="secondary"
              icon="scroll"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
            >
              {file ? 'Trocar arquivo' : 'Escolher PDF'}
            </PixelButton>
          </div>
        ) : (
          <FormField
            label="Link do PDF do edital"
            hint="Use o link direto do arquivo .pdf no site da banca ou do órgão."
          >
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="url"
                inputMode="url"
                placeholder="https://www.banca.org.br/edital-1-2026.pdf"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={busy}
              />
            )}
          </FormField>
        )}

        <FormField
          label="Cargo de interesse no edital"
          hint="O Escriba detalha o conteúdo programático só desse cargo (editais grandes ficam mais rápidos e precisos)."
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              placeholder={selected?.positionName ?? 'Ex.: Analista Judiciário — Área Administrativa'}
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              disabled={busy}
            />
          )}
        </FormField>

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-2 border-2 border-ruby-dark bg-[#fbe1de] px-2 py-1.5 text-sm font-semibold"
          >
            <PixelIcon name="warning" size={18} className="mt-0.5 shrink-0" /> {error}
          </p>
        ) : null}

        {phase.kind === 'uploading' ? (
          <div role="status" className="flex flex-col gap-1">
            <p className="text-sm font-semibold">
              Enviando {fmtBytes(phase.sent)} de {fmtBytes(phase.total)}…
            </p>
            <div className="pixel-bar" aria-hidden="true">
              <span className="bg-blue" style={{ width: `${(phase.sent / phase.total) * 100}%` }} />
            </div>
          </div>
        ) : phase.kind === 'downloading' ? (
          <p role="status" className="text-sm font-semibold">
            Baixando o PDF do site oficial…
          </p>
        ) : phase.kind === 'reading' ? (
          <div role="status" className="flex items-center gap-3 border-2 border-violet-dark bg-[#efe8ff] p-2">
            <OracleSprite scale={2} />
            <p className="text-sm">
              <strong className="font-display">O Escriba está lendo o edital</strong> (
              <Elapsed since={phase.since} />
              ). Editais grandes levam de 1 a 4 minutos. Se a página for fechada, a leitura pode ser retomada
              pela lista ao lado.
            </p>
          </div>
        ) : null}

        <PixelButton type="submit" variant="ai" size="lg" full icon="wizard" loading={busy}>
          Enviar e ler com o Escriba
        </PixelButton>
        <p className="text-xs text-ink-soft">
          O PDF é lido pela Gemini no servidor. Nada é publicado sem a sua conferência; o arquivo é descartado
          após a aprovação (guardamos só o nome, o tamanho e o hash).
        </p>
      </form>
    </ParchmentCard>
  );
}

function EditalCard({ e }: { e: EditalSummaryDto }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [since, setSince] = useState<number | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: editalKeys.list });
  const read = useMutation({
    mutationFn: () => {
      setSince(Date.now());
      return extractEdital(e.id);
    },
    onSuccess: (d) => {
      refresh();
      if (d.status === 'review') navigate(`/app/editais/${d.id}`);
      else toast.push('error', d.error ?? 'A leitura falhou.');
    },
    onError: (err) => toast.push('error', errorMessage(err)),
    onSettled: () => setSince(null),
  });
  const cancel = useMutation({
    mutationFn: () => api(`/api/editais/${e.id}/cancel`, { method: 'POST' }),
    onSuccess: refresh,
    onError: (err) => toast.push('error', errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: () => api(`/api/editais/${e.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmDelete(false);
      refresh();
      toast.push('success', 'Edital removido.');
    },
    onError: (err) => toast.push('error', errorMessage(err)),
  });
  const [label, tone] = STATUS_LABEL[e.status];
  // Momento da renderização inicial do cartão: a lista é reconsultada a cada 10 s durante leituras.
  const [mountedAt] = useState(() => Date.now());
  const stale = e.status === 'extracting' && mountedAt - new Date(e.updatedAt).getTime() > 6 * 60 * 1000;
  return (
    <li className="flex flex-col gap-2 border-2 border-parchment-3 bg-paper-soft p-3 text-ink shadow-[3px_3px_0_var(--color-outline)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate font-display font-bold">
            <PixelIcon name={e.source === 'link' ? 'map' : 'scroll'} size={18} />{' '}
            <span className="truncate">{e.fileName}</span>
          </p>
          <p className="truncate text-xs text-ink-soft">
            {e.contestLabel} · {fmtBytes(e.sizeBytes)} · {new Date(e.createdAt).toLocaleDateString('pt-BR')}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          <StatusBadge tone={e.isCurrent ? 'success' : 'future'}>
            {e.isCurrent ? 'Vigente' : 'Anterior'}
          </StatusBadge>
          <StatusBadge tone={tone}>{label}</StatusBadge>
        </div>
      </div>
      <EditalTimeline status={read.isPending ? 'extracting' : e.status} />
      {e.error && e.status === 'failed' ? (
        <p className="flex items-start gap-1.5 text-sm font-semibold text-ruby-dark">
          <PixelIcon name="warning" size={16} className="mt-0.5 shrink-0" /> {e.error}
        </p>
      ) : null}
      {read.isPending && since ? (
        <p role="status" className="text-sm">
          O Escriba está lendo… <Elapsed since={since} />
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {e.status === 'review' ? (
          <PixelLinkButton to={`/app/editais/${e.id}`} size="sm" icon="eye">
            Conferir dados
          </PixelLinkButton>
        ) : null}
        {e.status === 'approved' ? (
          <PixelLinkButton to={`/app/editais/${e.id}`} size="sm" variant="secondary" icon="books">
            Ver programa
          </PixelLinkButton>
        ) : null}
        {e.status === 'ready' || e.status === 'failed' || stale ? (
          <PixelButton
            size="sm"
            variant="ai"
            icon="wizard"
            onClick={() => read.mutate()}
            loading={read.isPending}
          >
            {e.status === 'ready' ? 'Ler com o Escriba' : 'Tentar a leitura de novo'}
          </PixelButton>
        ) : null}
        {e.status === 'extracting' && !stale && !read.isPending ? (
          <p className="text-sm text-ink-soft">
            Leitura em andamento em outra aba ou dispositivo. Atualize em instantes.
          </p>
        ) : null}
        {e.status === 'uploading' ? (
          <p className="text-sm text-ink-soft">
            Envio interrompido ({e.uploadedChunks}/{e.totalChunks} partes). Cancele e envie o PDF de novo.
          </p>
        ) : null}
        {e.status !== 'approved' && e.status !== 'canceled' ? (
          <PixelButton size="sm" variant="ghost" onClick={() => cancel.mutate()} loading={cancel.isPending}>
            Cancelar
          </PixelButton>
        ) : null}
        <PixelButton size="sm" variant="ghost" icon="close" onClick={() => setConfirmDelete(true)}>
          Excluir
        </PixelButton>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Excluir edital?"
        confirmLabel="Excluir"
        description={
          e.status === 'approved'
            ? 'O registro do edital será apagado. O programa já aprovado continua no seu cargo.'
            : 'O edital e os dados extraídos serão apagados.'
        }
      />
    </li>
  );
}

type Filter = 'todos' | 'vigentes' | 'anteriores' | 'versoes';
type Section = 'editais' | 'versoes' | 'extracoes' | 'fontes';

const STEP7: Array<{
  label: string;
  icon: 'scroll' | 'shield' | 'wizard' | 'eye' | 'check' | 'temple' | 'cap';
}> = [
  { label: 'Upload', icon: 'scroll' },
  { label: 'Validação', icon: 'shield' },
  { label: 'Extração', icon: 'wizard' },
  { label: 'Revisão', icon: 'eye' },
  { label: 'Aprovação', icon: 'check' },
  { label: 'Pesquisa', icon: 'temple' },
  { label: 'Curso', icon: 'cap' },
];

/** Etapa atual (0–7) do edital no fluxo completo; 7 = tudo concluído. */
function stage(e: EditalSummaryDto, researched: boolean, course: boolean): number {
  switch (e.status) {
    case 'uploading':
      return 0;
    case 'ready':
    case 'extracting':
    case 'failed':
      return 2;
    case 'review':
      return 3;
    case 'canceled':
      return 0;
    case 'approved':
      return !researched ? 5 : !course ? 6 : 7;
  }
}

/** Número da versão de cada edital dentro do mesmo cargo (ordem de importação). */
function versions(list: EditalSummaryDto[]): Map<string, number> {
  const by = new Map<string, EditalSummaryDto[]>();
  for (const e of [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
    by.set(e.positionId, [...(by.get(e.positionId) ?? []), e]);
  const out = new Map<string, number>();
  for (const arr of by.values()) arr.forEach((e, i) => out.set(e.id, i + 1));
  return out;
}

function ProcessStepper({
  e,
  researched,
  course,
}: {
  e: EditalSummaryDto;
  researched: boolean;
  course: boolean;
}) {
  const cur = stage(e, researched, course);
  const failed = e.status === 'failed';
  const pct = Math.round((Math.min(cur, 7) / 7) * 100);
  return (
    <section className="frame frame-parchment mb-3" aria-labelledby="proc-titulo">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 id="proc-titulo" className="flex items-center gap-2 font-display text-xl font-bold">
          <PixelIcon name="temple" size={26} /> Processamento do Edital — {e.contestLabel}
        </h2>
        <span
          className={cn(
            'ml-auto border-2 border-outline px-2 py-0.5 font-display text-sm font-bold',
            failed
              ? 'bg-ruby text-parchment'
              : cur >= 7
                ? 'bg-emerald text-parchment'
                : 'bg-violet-dark text-parchment',
          )}
        >
          {failed ? '✕ Falhou' : cur >= 7 ? '✓ Concluído' : '✦ Em andamento'}
        </span>
      </div>
      <ol className="flex items-start" aria-label="Etapas do processamento">
        {STEP7.map((s, i) => {
          const done = i < cur;
          const now = i === cur;
          return (
            <li key={s.label} className="relative flex flex-1 flex-col items-center gap-1 text-center">
              {i > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-[17px] right-1/2 h-1.5 w-full',
                    done || now ? 'bg-emerald' : 'bg-parchment-3',
                  )}
                />
              ) : null}
              <span
                className={cn(
                  'relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-outline',
                  done ? 'bg-emerald' : now ? (failed ? 'bg-ruby' : 'bg-blue') : 'bg-[#c9c3dc]',
                )}
              >
                {done ? (
                  <PixelIcon name="check" size={18} />
                ) : now ? (
                  <PixelIcon name={failed ? 'warning' : 'play'} size={16} />
                ) : null}
              </span>
              <span className="font-display text-sm leading-tight font-bold">{s.label}</span>
              <span className="text-[11px] text-ink-soft">
                {done
                  ? '✓'
                  : now
                    ? failed
                      ? 'Com falha'
                      : e.status === 'extracting'
                        ? 'Lendo…'
                        : 'Em análise'
                    : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold">Progresso: {pct}%</span>
        <span className="pixel-bar block h-3.5 min-w-40 flex-1" role="img" aria-label={`Progresso ${pct}%`}>
          <span className="bg-blue" style={{ width: `${pct}%` }} />
        </span>
        <span className="text-xs text-ink-soft">
          Iniciado: {new Date(e.createdAt).toLocaleDateString('pt-BR')} • Última atualização:{' '}
          {new Date(e.updatedAt).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>
      {cur === 5 ? (
        <p className="mt-2 text-sm">
          Próximo passo: pesquisar a banca em{' '}
          <Link to="/app/bancas" className="font-bold underline">
            Inteligência de Bancas
          </Link>
          .
        </p>
      ) : cur === 6 ? (
        <p className="mt-2 text-sm">
          Próximo passo: estruturar os cursos na{' '}
          <Link to="/app/academia/forja" className="font-bold underline">
            Forja do Conhecimento
          </Link>
          .
        </p>
      ) : null}
    </section>
  );
}

/** T20–T24 — Arquivo Real (protótipo): indicadores, etapas do processamento, abas e tabela de versões. */
export function EditaisPage() {
  useDocumentTitle('Arquivo Real — Editais');
  const contests = useQuery({
    queryKey: keys.contests,
    queryFn: () => api<ContestSummary[]>('/api/contests'),
  });
  const list = useQuery({
    queryKey: editalKeys.list,
    queryFn: () => api<EditalSummaryDto[]>('/api/editais'),
    // Enquanto algum edital estiver em leitura (talvez em outra aba), consulta o estado real a cada 10 s.
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === 'extracting') ? 10_000 : false),
  });
  const board = useBoard();
  const exams = useQuery({ queryKey: ['provas'], queryFn: () => api<PastExamDto[]>('/api/provas') });
  const dash = useDashboard();
  const syllabus = useSyllabus();
  const [showImport, setShowImport] = useState(false);
  const [filter, setFilter] = useState<Filter>('todos');
  const [section, setSection] = useState<Section>('editais');
  const [term, setTerm] = useState('');
  const [actions, setActions] = useState<EditalSummaryDto | null>(null);

  const all = (list.data ?? []).filter((e) => e.status !== 'canceled');
  const ver = versions(list.data ?? []);
  const researched =
    board.data?.report?.status === 'ready' || (exams.data ?? []).some((x) => x.status === 'analyzed');
  const course = (dash.data?.campaign.subjects ?? []).some((s) => s.structured);
  const featured = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const processing = all.filter((e) =>
    ['uploading', 'ready', 'extracting', 'review'].includes(e.status),
  ).length;
  const stored = all.filter((e) => !e.pdfPurgedAt).reduce((s, e) => s + e.sizeBytes, 0);
  const s = term.trim().toLowerCase();
  const rows = all
    .filter((e) =>
      filter === 'vigentes'
        ? e.isCurrent
        : filter === 'anteriores'
          ? !e.isCurrent
          : filter === 'versoes'
            ? (ver.get(e.id) ?? 1) > 1
            : true,
    )
    .filter((e) => !s || e.fileName.toLowerCase().includes(s) || e.contestLabel.toLowerCase().includes(s));
  const syl = syllabus.data;
  const approvedCurrent = all.find((e) => e.status === 'approved' && e.id === syl?.editalId);

  return (
    <>
      <BoardTitle
        icon="scroll"
        title="Arquivo Real — Editais"
        subtitle="Importe, processe, confira e gerencie os editais do seu concurso."
        right={
          <PixelButton icon="plus" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport}>
            {showImport ? 'Fechar importação' : 'Importar Edital'}
          </PixelButton>
        }
      />

      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Kpi icon="books" label="Editais no arquivo" value={all.length} />
        <Kpi icon="hourglass" label="Em processamento" value={processing} />
        <Kpi icon="check" label="Aprovados" value={all.filter((e) => e.status === 'approved').length} />
        <Kpi
          icon="warning"
          label="Versões / retificações"
          value={all.filter((e) => (ver.get(e.id) ?? 1) > 1).length}
        />
        <Kpi icon="pdf" label="Armazenado" value={fmtBytes(stored)} sub="PDFs ainda guardados" />
      </div>

      {showImport || (list.isSuccess && !all.length) ? (
        <div className="mb-3">
          {contests.isLoading ? (
            <Skeleton className="h-[420px]" />
          ) : contests.isError ? (
            <PixelPanel>
              <ErrorState message={errorMessage(contests.error)} onRetry={() => contests.refetch()} />
            </PixelPanel>
          ) : (
            <ImportPanel contests={contests.data ?? []} />
          )}
        </div>
      ) : null}

      {featured ? <ProcessStepper e={featured} researched={researched} course={course} /> : null}

      <section className="frame frame-parchment" aria-label="Arquivo de editais">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <PillTabs<Section>
            label="Seção do arquivo"
            value={section}
            onChange={setSection}
            items={[
              { id: 'editais', label: 'Meus Editais', count: all.length },
              { id: 'versoes', label: 'Versões e Retificações' },
              { id: 'extracoes', label: 'Extrações' },
              { id: 'fontes', label: 'Fontes e Citações' },
            ]}
          />
        </div>

        {list.isLoading ? (
          <LoadingState />
        ) : list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
        ) : !all.length ? (
          <EmptyState
            tone="parchment"
            icon="scroll"
            title="Nenhum edital importado"
            description={
              <>
                Envie o PDF ou cole o link oficial acima. Sem edital aberto (ex.: INSS, BB)? Use o{' '}
                <strong>edital anterior</strong> como referência — a data da prova fica em aberto até o novo
                sair.
              </>
            }
          />
        ) : section === 'editais' ? (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <PillTabs<Filter>
                label="Filtrar editais"
                size="sm"
                value={filter}
                onChange={setFilter}
                items={[
                  { id: 'todos', label: 'Todos', count: all.length },
                  { id: 'vigentes', label: 'Vigentes', count: all.filter((e) => e.isCurrent).length },
                  { id: 'anteriores', label: 'Anteriores', count: all.filter((e) => !e.isCurrent).length },
                  {
                    id: 'versoes',
                    label: 'Retificações',
                    count: all.filter((e) => (ver.get(e.id) ?? 1) > 1).length,
                  },
                ]}
              />
              <label className="ml-auto flex w-full max-w-xs items-center gap-1">
                <span className="sr-only">Buscar edital</span>
                <Input
                  placeholder="Buscar edital, órgão ou cargo…"
                  value={term}
                  onChange={(ev) => setTerm(ev.target.value)}
                />
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b-2 border-parchment-3 text-left font-display">
                    <th className="py-1">Edital / Documento</th>
                    <th>Concurso e Cargo</th>
                    <th className="text-center">Versão</th>
                    <th>Status</th>
                    <th>Atualizado em</th>
                    <th className="text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const [label, tone] = STATUS_LABEL[e.status];
                    return (
                      <tr key={e.id} className="border-b border-parchment-3/70 hover:bg-gold/15">
                        <td className="py-1.5">
                          <span className="flex items-center gap-2 font-semibold">
                            <PixelIcon name={e.source === 'link' ? 'map' : 'pdf'} size={22} />
                            <span className="max-w-[240px] truncate">{e.fileName}</span>
                          </span>
                        </td>
                        <td className="max-w-[260px] truncate">
                          {e.contestLabel}
                          <span className="block text-xs text-ink-soft">
                            {e.isCurrent ? 'Edital vigente' : 'Edital anterior (referência)'}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="border-2 border-outline bg-blue px-1.5 font-display font-bold">
                            v{ver.get(e.id) ?? 1}
                          </span>
                        </td>
                        <td>
                          <StatusBadge tone={tone}>{label}</StatusBadge>
                        </td>
                        <td className="whitespace-nowrap">
                          {new Date(e.updatedAt).toLocaleDateString('pt-BR')}
                        </td>
                        <td className="text-right whitespace-nowrap">
                          {e.status === 'review' || e.status === 'approved' ? (
                            <Link
                              to={`/app/editais/${e.id}`}
                              aria-label={`Abrir ${e.fileName}`}
                              className="mr-1 inline-flex h-8 w-8 items-center justify-center border-2 border-outline bg-paper-soft hover:bg-gold/40"
                            >
                              <PixelIcon name="eye" size={18} />
                            </Link>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setActions(e)}
                            aria-label={`Ações de ${e.fileName}`}
                            className="inline-flex h-8 w-8 items-center justify-center border-2 border-outline bg-paper-soft font-bold hover:bg-gold/40"
                          >
                            ⋯
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length ? (
                <p className="py-4 text-center text-sm text-ink-soft">Nenhum edital neste filtro.</p>
              ) : null}
            </div>
          </>
        ) : section === 'versoes' ? (
          <ul className="flex flex-col gap-3">
            {[...new Set(all.map((e) => e.positionId))].map((pid) => {
              const vs = all
                .filter((e) => e.positionId === pid)
                .sort((a, b) => (ver.get(a.id) ?? 0) - (ver.get(b.id) ?? 0));
              return (
                <li key={pid} className="border-2 border-parchment-3 bg-paper-soft p-2">
                  <p className="mb-1 font-display font-bold">{vs[0]!.contestLabel}</p>
                  <ol className="flex flex-col gap-1 text-sm">
                    {vs.map((e) => (
                      <li key={e.id} className="flex flex-wrap items-center gap-2">
                        <span className="border-2 border-outline bg-blue px-1.5 font-display font-bold">
                          v{ver.get(e.id)}
                        </span>
                        <span className="flex-1 truncate">{e.fileName}</span>
                        <span className="text-xs">{e.isCurrent ? 'Vigente' : 'Anterior'}</span>
                        <StatusBadge tone={STATUS_LABEL[e.status][1]}>
                          {STATUS_LABEL[e.status][0]}
                        </StatusBadge>
                        <span className="text-xs text-ink-soft">
                          {new Date(e.createdAt).toLocaleDateString('pt-BR')}
                        </span>
                      </li>
                    ))}
                  </ol>
                </li>
              );
            })}
            <p className="text-xs text-ink-soft">
              Retificações entram como nova versão do mesmo cargo: importe o PDF retificado para o mesmo
              concurso. O edital vigente e suas retificações prevalecem sobre os anteriores.
            </p>
          </ul>
        ) : section === 'extracoes' ? (
          <ul className="flex flex-col gap-2 text-sm">
            {all
              .filter((e) => e.status === 'review' || e.status === 'approved' || e.status === 'failed')
              .map((e) => (
                <li
                  key={e.id}
                  className="flex flex-wrap items-center gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
                >
                  <PixelIcon name="wizard" size={22} />
                  <span className="flex-1">
                    <strong>{e.fileName}</strong>
                    <span className="block text-xs text-ink-soft">
                      Escriba {e.model ? `(${e.model})` : ''} · {e.attempts} tentativa(s)
                      {e.approvedAt
                        ? ` · aprovado em ${new Date(e.approvedAt).toLocaleDateString('pt-BR')}`
                        : ''}
                    </span>
                  </span>
                  <StatusBadge tone={STATUS_LABEL[e.status][1]}>{STATUS_LABEL[e.status][0]}</StatusBadge>
                  {e.status !== 'failed' ? (
                    <PixelLinkButton to={`/app/editais/${e.id}`} size="sm" variant="secondary" icon="eye">
                      {e.status === 'review' ? 'Conferir' : 'Ver dados'}
                    </PixelLinkButton>
                  ) : null}
                </li>
              ))}
          </ul>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {all.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <PixelIcon name={e.source === 'link' ? 'map' : 'pdf'} size={20} />
                {e.sourceUrl ? (
                  <a
                    href={e.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 truncate underline"
                  >
                    {e.sourceUrl}
                  </a>
                ) : (
                  <span className="flex-1 truncate">
                    {e.fileName} (enviado por você{e.pdfPurgedAt ? '; PDF já apagado pela retenção' : ''})
                  </span>
                )}
              </li>
            ))}
            {(board.data?.report?.sources ?? []).map((src) => (
              <li key={src.uri} className="flex items-center gap-2">
                <PixelIcon name="temple" size={20} />
                <a
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 truncate underline"
                >
                  {src.title || src.uri}
                </a>
                <span className="text-xs text-ink-soft">Pesquisa da banca</span>
              </li>
            ))}
            <p className="text-xs text-ink-soft">
              Cada dado extraído guarda a página de origem no edital; veja na conferência. Fontes da pesquisa
              da banca vêm da busca do Gemini (com link).
            </p>
          </ul>
        )}
      </section>

      {syl && syl.subjects.length ? (
        <section
          className="frame frame-gold-night mt-3 flex flex-wrap items-center gap-4 text-parchment"
          aria-label="Resumo do conteúdo"
        >
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-gold">
            <PixelIcon name="books" size={24} /> Resumo do Conteúdo
            {approvedCurrent ? ` (v${ver.get(approvedCurrent.id)})` : ''}
          </h2>
          <span className="flex items-center gap-2 font-display text-lg">
            <PixelIcon name="openbook" size={24} /> {syl.subjects.length} Disciplinas
          </span>
          <span className="flex items-center gap-2 font-display text-lg">
            <PixelIcon name="scroll" size={24} /> {syl.subjects.reduce((n, x) => n + x.topics.length, 0)}{' '}
            Tópicos
          </span>
          <span className="flex items-center gap-2 font-display text-lg">
            <PixelIcon name="swords" size={24} />{' '}
            {syl.subjects.some((x) => x.questions)
              ? `${syl.subjects.reduce((n, x) => n + (x.questions ?? 0), 0)} Questões`
              : '— Questões'}
          </span>
          {syl.editalId ? (
            <PixelLinkButton
              to={`/app/editais/${syl.editalId}`}
              variant="ai"
              icon="arrowright"
              className="ml-auto"
            >
              Ver Conteúdo Programático
            </PixelLinkButton>
          ) : null}
        </section>
      ) : null}

      <Modal open={actions !== null} onClose={() => setActions(null)} title="Ações do edital">
        {actions ? (
          <ul>
            <EditalCard key={actions.id} e={(list.data ?? []).find((x) => x.id === actions.id) ?? actions} />
          </ul>
        ) : null}
      </Modal>
    </>
  );
}
