import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { PastExamDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { useBoard } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui/Feedback';
import { Checkbox, Input } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { AiWorking, civil } from '@/features/academia/kit';
import { validatePdf } from '@/features/editais/upload';
import { uploadProva, useProvas } from './provas';

const STATUS: Record<
  PastExamDto['status'],
  { tone: 'success' | 'info' | 'warning' | 'danger' | 'ai'; label: string }
> = {
  uploading: { tone: 'warning', label: 'Enviando' },
  ready: { tone: 'info', label: 'Pronta para análise' },
  analyzing: { tone: 'ai', label: 'Analisando…' },
  analyzed: { tone: 'success', label: 'Analisada' },
  failed: { tone: 'danger', label: 'Falhou' },
};

/** T31 — Provas Anteriores: importação (PDF ou link público) e classificação pelo Analista. */
export function ProvasPage() {
  useDocumentTitle('Provas Anteriores');
  const q = useProvas();
  const board = useBoard();
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [del, setDel] = useState<PastExamDto | null>(null);
  // Importar questões oficiais (com gabarito oficial) para o banco pessoal de estudo.
  const [importQ, setImportQ] = useState(false);
  const [answerKey, setAnswerKey] = useState('');
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['provas'] });
    void qc.invalidateQueries({ queryKey: ['incidencia'] });
  };

  const analyze = async (id: string) => {
    setBusy(id);
    try {
      const r = await api<PastExamDto>(`/api/provas/${id}/analyze`, {
        body: importQ ? { importQuestions: true, answerKey: answerKey.trim() || null } : {},
      });
      if (r.status === 'analyzed')
        toast.push(
          'success',
          r.importedCount !== null
            ? `Prova analisada: ${r.questionCount} questões classificadas. ${r.importNote ?? ''}`
            : `Prova analisada: ${r.questionCount} questões classificadas.`,
        );
      else toast.push('error', r.error ?? 'Falha na análise.');
    } catch (e) {
      toast.push('error', errorMessage(e));
    } finally {
      setBusy(null);
      refresh();
    }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const bad = validatePdf(f);
    if (bad) return toast.push('error', bad);
    try {
      setProgress(0);
      const r = await uploadProva(f, (s, t) => setProgress(s / t));
      setProgress(null);
      refresh();
      await analyze(r.id);
    } catch (e) {
      setProgress(null);
      toast.push('error', errorMessage(e));
      refresh();
    }
  };
  const fromLink = async (url: string) => {
    setBusy('link');
    try {
      const r = await api<PastExamDto>('/api/provas/link', { body: { url } });
      setLink('');
      refresh();
      await analyze(r.id);
    } catch (e) {
      toast.push('error', errorMessage(e));
      setBusy(null);
    }
  };
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (link.trim()) void fromLink(link.trim());
  };
  const verified = board.data?.report?.report?.pastExams ?? [];
  const imported = new Set((q.data ?? []).map((x) => x.sourceUrl));

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-ruby-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="scroll" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Provas Anteriores</h1>
          <p className="text-muted">
            Importe cadernos de prova da banca: o Analista classifica cada questão para o Mapa de Incidência.
          </p>
        </div>
        <PixelLinkButton to="/app/bancas/incidencia" className="ml-auto" icon="chart">
          Mapa de Incidência
        </PixelLinkButton>
      </header>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="frame frame-parchment">
          <h2 className="mb-2 font-display text-xl font-bold">Importar prova</h2>
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void onFile(e.dataTransfer.files[0]);
            }}
            disabled={progress !== null || busy !== null}
            className="flex w-full flex-col items-center gap-2 border-[3px] border-dashed border-violet-dark bg-[#ece4fb] p-5 text-center hover:bg-[#e3d8fa]"
          >
            <PixelIcon name="pdf" size={48} />
            <span className="font-display text-lg font-bold">Arraste o PDF da prova aqui</span>
            <span className="text-sm">ou clique para selecionar · até 30 MB</span>
          </button>
          <input
            ref={input}
            type="file"
            accept="application/pdf,.pdf"
            className="sr-only"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          {progress !== null ? (
            <p className="mt-2 text-sm font-semibold" role="status">
              Enviando… {Math.round(progress * 100)}%
            </p>
          ) : null}
          <form onSubmit={onSubmit} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="prova-link">
              Link público do PDF da prova
            </label>
            <Input
              id="prova-link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://… link público do PDF da prova"
            />
            <PixelButton type="submit" icon="arrowright" loading={busy === 'link'} disabled={!link.trim()}>
              Importar
            </PixelButton>
          </form>
          <fieldset className="mt-3 border-2 border-violet-dark bg-[#f2ecfd] p-2">
            <legend className="px-1 font-display font-bold">Questões oficiais para treinar</legend>
            <Checkbox
              checked={importQ}
              onChange={(e) => setImportQ(e.target.checked)}
              label="Importar as questões desta prova para o meu banco pessoal (Arena e simulados)"
            />
            {importQ ? (
              <div className="mt-2">
                <label htmlFor="gabarito" className="font-semibold">
                  Gabarito oficial (definitivo)
                </label>
                <textarea
                  id="gabarito"
                  value={answerKey}
                  onChange={(e) => setAnswerKey(e.target.value)}
                  rows={3}
                  maxLength={4000}
                  placeholder="Ex.: 1-A 2-C 3-E 4-B 5-X (X = anulada)  ·  ou  C E C E… para Certo/Errado"
                  className="pixel-input mt-1 w-full"
                  aria-describedby="gabarito-dica"
                />
                <p id="gabarito-dica" className="text-xs text-ink-soft">
                  Copie do gabarito definitivo publicado pela banca. A correção usa SOMENTE este gabarito (ou
                  o impresso no próprio PDF, se você deixar vazio); questões sem gabarito, anuladas ou que
                  dependem de imagem não são importadas. As questões ficam só no seu banco, para estudo
                  pessoal.
                </p>
              </div>
            ) : null}
          </fieldset>
          <p className="mt-2 text-xs text-ink-soft">
            A classificação (disciplina, assunto, dificuldade) alimenta o Mapa de Incidência; o PDF é apagado
            após a análise. Links passam por proteção contra redes internas e precisam apontar para um PDF.
          </p>
          {busy && busy !== 'link' ? (
            <AiWorking
              className="mt-3"
              title="O Analista está classificando a prova"
              detail="Lendo o caderno e classificando cada questão pelas disciplinas do seu edital."
            />
          ) : null}
        </section>

        <section className="frame frame-gold-night text-parchment">
          <h2 className="mb-2 font-display text-xl font-bold text-gold">
            Provas encontradas pelo Explorador
          </h2>
          {verified.length ? (
            <ul className="flex flex-col gap-1.5">
              {verified.map((e) => (
                <li
                  key={e.url}
                  className="flex flex-wrap items-center gap-2 border-2 border-surface-3 bg-surface-2 p-2 text-sm"
                >
                  <span className="min-w-0 flex-1">
                    <b>{e.agency}</b> — {e.position} {e.year ? `(${e.year})` : ''}
                  </span>
                  <a
                    href={e.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-xs underline"
                  >
                    fonte ↗
                  </a>
                  <PixelButton
                    size="sm"
                    variant="ai"
                    icon="chart"
                    disabled={imported.has(e.url) || busy !== null}
                    onClick={() => void fromLink(e.url)}
                  >
                    {imported.has(e.url) ? 'Importada' : 'Analisar'}
                  </PixelButton>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon="eye"
              title="Nenhuma prova verificada ainda"
              description="Pesquise a banca em Inteligência de Bancas: provas com link verificado aparecem aqui para análise com um clique. Se o link levar a uma página (não a um PDF), baixe o caderno e importe ao lado."
              action={
                <PixelLinkButton to="/app/bancas" variant="secondary" icon="temple">
                  Pesquisar a banca
                </PixelLinkButton>
              }
            />
          )}
        </section>
      </div>

      <section className="frame frame-parchment mt-3">
        <h2 className="mb-2 font-display text-xl font-bold">Suas provas ({q.data?.length ?? 0})</h2>
        {q.isLoading ? (
          <Skeleton className="h-32" />
        ) : q.isError ? (
          <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
        ) : !q.data?.length ? (
          <p className="text-sm text-ink-soft">Nenhuma prova importada.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left font-display text-xs text-ink-soft">
                <tr>
                  <th className="py-1">Prova</th>
                  <th>Ano</th>
                  <th>Banca / Órgão</th>
                  <th>Questões</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.map((e) => (
                  <tr key={e.id} className="border-t-2 border-parchment-3">
                    <td className="max-w-[260px] truncate py-1.5 font-semibold">
                      {e.sourceUrl ? (
                        <a
                          href={e.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="underline"
                        >
                          {e.fileName}
                        </a>
                      ) : (
                        e.fileName
                      )}
                      <span className="block text-xs font-normal text-ink-soft">
                        importada em {civil(e.createdAt)}
                      </span>
                    </td>
                    <td>{e.year ?? '—'}</td>
                    <td>{[e.board, e.agency].filter(Boolean).join(' · ') || '—'}</td>
                    <td>
                      {e.questionCount ?? '—'}
                      {e.importedCount !== null ? (
                        <span className="block text-xs text-emerald-dark" title={e.importNote ?? ''}>
                          {e.importedCount} no seu banco
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <StatusBadge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</StatusBadge>
                      {e.error ? (
                        <span className="block max-w-[220px] text-xs text-ruby-dark">{e.error}</span>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap">
                      {e.status === 'ready' || e.status === 'failed' ? (
                        <PixelButton
                          size="sm"
                          variant="ai"
                          icon="chart"
                          loading={busy === e.id}
                          disabled={busy !== null && busy !== e.id}
                          onClick={() => void analyze(e.id)}
                        >
                          {e.status === 'failed' ? 'Tentar de novo' : 'Analisar'}
                        </PixelButton>
                      ) : null}{' '}
                      <PixelButton
                        size="sm"
                        variant="ghost"
                        icon="close"
                        aria-label={`Excluir ${e.fileName}`}
                        onClick={() => setDel(e)}
                      >
                        Excluir
                      </PixelButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-ink-soft">
          Dica: quanto mais provas do mesmo órgão/cargo e banca, mais confiável a incidência.{' '}
          <Link to="/app/bancas/incidencia" className="underline">
            Ver o mapa
          </Link>
        </p>
      </section>

      <ConfirmDialog
        open={!!del}
        onCancel={() => setDel(null)}
        onConfirm={async () => {
          if (!del) return;
          try {
            await api(`/api/provas/${del.id}`, { method: 'DELETE' });
            toast.push('success', 'Prova removida do mapa.');
          } catch (e) {
            toast.push('error', errorMessage(e));
          }
          setDel(null);
          refresh();
        }}
        title="Excluir prova?"
        confirmLabel="Excluir"
        description={
          <p>A classificação desta prova sai do Mapa de Incidência. Essa ação não pode ser desfeita.</p>
        }
      />
    </>
  );
}
