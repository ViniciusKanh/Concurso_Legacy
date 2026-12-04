import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary, EditalDetailDto, EditalSummaryDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState, Skeleton, useToast } from '@/components/ui/Feedback';
import { FormField, Input, Select } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { ConfirmDialog } from '@/components/ui/Overlay';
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
                    : 'border-parchment-3 bg-[#fbf3de] hover:border-gold-dark',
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
              dragging ? 'border-gold-dark bg-[#fff1c9]' : 'border-parchment-3 bg-[#fbf3de]',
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
    <li className="flex flex-col gap-2 border-2 border-parchment-3 bg-[#fbf3de] p-3 text-ink shadow-[3px_3px_0_var(--color-outline)]">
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

/** T20–T24 — Arquivo Real: importação, processamento e acesso à conferência. */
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

  return (
    <>
      <PageHeader
        icon="scroll"
        title="Arquivo Real — Editais"
        subtitle="Importe o edital: o Escriba lê, você confere e o reino monta sua preparação."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Arquivo Real' }]}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        {contests.isLoading ? (
          <Skeleton className="h-[520px]" />
        ) : contests.isError ? (
          <PixelPanel>
            <ErrorState message={errorMessage(contests.error)} onRetry={() => contests.refetch()} />
          </PixelPanel>
        ) : (
          <ImportPanel contests={contests.data ?? []} />
        )}

        <PixelPanel title="Pergaminhos do Arquivo" icon="books">
          {list.isLoading ? (
            <LoadingState />
          ) : list.isError ? (
            <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
          ) : !list.data?.length ? (
            <EmptyState
              icon="scroll"
              title="Nenhum edital importado"
              description={
                <>
                  Envie o PDF ou cole o link oficial ao lado. Sem edital aberto (ex.: INSS, BB)? Use o{' '}
                  <strong>edital anterior</strong> como referência — a data da prova fica em aberto até o novo
                  sair.
                </>
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {list.data.map((e) => (
                <EditalCard key={e.id} e={e} />
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">
            Depois de aprovar: estruture os cursos na{' '}
            <Link to="/app/academia/forja" className="underline">
              Forja do Conhecimento
            </Link>
            , pesquise a banca em{' '}
            <Link to="/app/bancas" className="underline">
              Inteligência de Bancas
            </Link>{' '}
            e acompanhe o{' '}
            <Link to="/app/planejador" className="underline">
              Planejador
            </Link>
            .
          </p>
        </PixelPanel>
      </div>
    </>
  );
}
