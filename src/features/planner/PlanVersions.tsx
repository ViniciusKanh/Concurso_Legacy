import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PlanDto, PlanModeId, PlansDto } from '@shared/api';
import { fmtMinutes } from '@shared/domain/plan';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { useToast } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { Input } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';

export const MODE_LABEL: Record<PlanModeId, { label: string; hint: string }> = {
  edital: { label: 'Edital', hint: 'Questões × peso do edital' },
  incidencia: { label: 'Edital + incidência', hint: 'Soma a incidência histórica das provas analisadas' },
  adaptativo: { label: 'Adaptativo', hint: 'Soma incidência, seu acerto por disciplina e o avanço no curso' },
};

export function usePlans(mode: PlanModeId) {
  return useQuery({ queryKey: ['plans', mode], queryFn: () => api<PlansDto>(`/api/plans?mode=${mode}`) });
}

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

/**
 * Plano aprovado e versionado: aprovação, replanejamento com comparação (atual × proposta, com motivos) e histórico.
 * Aprovar cria uma nova versão; a anterior é arquivada (nunca apagada).
 */
export function PlanVersions({
  mode,
  setMode,
  data,
}: {
  mode: PlanModeId;
  setMode: (m: PlanModeId) => void;
  data: PlansDto;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(!data.active);
  const [note, setNote] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const approve = useMutation({
    mutationFn: () => api<PlansDto>('/api/plans/approve', { body: { mode, note: note || undefined } }),
    onSuccess: (r) => {
      qc.setQueryData(['plans', mode], r);
      void qc.invalidateQueries({ queryKey: ['plans'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
      setOpen(false);
      setNote('');
      toast.push('success', `Plano versão ${r.active?.version ?? ''} aprovado.`);
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const a = data.active;
  const p = data.proposal;
  const cur = new Map((a?.subjects ?? []).map((s) => [s.id, s]));
  return (
    <section className="frame frame-gold-night mb-4 text-parchment" aria-labelledby="plano-versao">
      <div className="flex flex-wrap items-center gap-3">
        <PixelIcon name="scroll" size={32} />
        <div className="min-w-0 flex-1">
          <h2 id="plano-versao" className="font-display text-lg font-bold text-gold">
            {a ? `Plano aprovado — versão ${a.version}` : 'Plano sugerido (ainda não aprovado)'}
          </h2>
          <p className="text-sm text-muted">
            {a
              ? `${MODE_LABEL[a.mode].label} · aprovado em ${date(a.approvedAt)} · ${fmtMinutes(a.weeklyMinutes)}/semana${a.note ? ` · “${a.note}”` : ''}`
              : 'Revise a distribuição e aprove para registrar a versão 1. Você pode replanejar quando quiser — o histórico fica guardado.'}
          </p>
        </div>
        {a ? (
          <PixelButton variant="ai" icon="cycle" onClick={() => setOpen((o) => !o)}>
            {open ? 'Fechar replanejamento' : 'Replanejar'}
          </PixelButton>
        ) : null}
      </div>
      {data.stale ? (
        <p className="mt-2 flex items-center gap-2 border-2 border-gold-dark bg-gold/15 p-2 text-sm">
          <PixelIcon name="warning" size={18} />
          {data.stale.availabilityChanged ? 'Sua disponibilidade mudou' : 'O programa do edital mudou'} desde
          a aprovação. O plano continua respeitando a disponibilidade atual, mas vale replanejar.
        </p>
      ) : null}
      {open && p ? (
        <div className="mt-3 border-t-2 border-outline/60 pt-3">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Critério do plano">
            {(Object.keys(MODE_LABEL) as PlanModeId[]).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                title={MODE_LABEL[m].hint}
                className={cn(
                  'border-2 border-outline px-3 py-1 font-display text-sm font-bold',
                  mode === m ? 'bg-gold text-ink' : 'bg-surface-2 hover:bg-surface-3',
                )}
              >
                {MODE_LABEL[m].label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">
            {MODE_LABEL[mode].hint}.{' '}
            {mode !== 'edital' && !p.basis.incidenceUsed
              ? 'Ainda não há provas analisadas: a incidência não entra no cálculo. '
              : ''}
            {mode === 'adaptativo' ? `Baseado em ${p.basis.answers} resposta(s) suas.` : ''}
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-1">Disciplina</th>
                  {a ? <th>Atual</th> : null}
                  <th>Proposta</th>
                  {a ? <th>Mudança</th> : null}
                  <th>Por quê</th>
                </tr>
              </thead>
              <tbody>
                {p.subjects.map((s) => {
                  const c = cur.get(s.id);
                  const delta = c ? s.weeklyMinutes - Math.floor((c.share * p.weeklyMinutes) / 5) * 5 : null;
                  return (
                    <tr key={s.id} className="border-t border-outline/40 align-top">
                      <td className="py-1 pr-2 font-semibold">{s.name}</td>
                      {a ? (
                        <td className="pr-2">
                          {c ? fmtMinutes(Math.floor((c.share * p.weeklyMinutes) / 5) * 5) : 'nova'}
                        </td>
                      ) : null}
                      <td className="pr-2 font-display font-bold text-gold">{fmtMinutes(s.weeklyMinutes)}</td>
                      {a ? (
                        <td
                          className={cn(
                            'pr-2 font-bold',
                            delta && delta > 0 ? 'text-emerald' : delta && delta < 0 ? 'text-ruby' : '',
                          )}
                        >
                          {delta === null
                            ? '—'
                            : delta === 0
                              ? '='
                              : `${delta > 0 ? '+' : '−'}${fmtMinutes(Math.abs(delta))}`}
                        </td>
                      ) : null}
                      <td className="text-xs text-muted">{s.reasons.join(' · ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <form
            className="mt-2 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              approve.mutate();
            }}
          >
            <Input
              aria-label="Observação da versão (opcional)"
              placeholder="Observação (opcional) — ex.: após o simulado 2"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              className="min-w-[220px] flex-1"
            />
            <PixelButton type="submit" icon="check" loading={approve.isPending}>
              {a ? `Aprovar versão ${(a.version ?? 0) + 1}` : 'Aprovar este plano'}
            </PixelButton>
          </form>
          <p className="mt-1 text-xs text-muted">
            Replanejar muda só o que vem pela frente: o estudo já feito continua registrado. Nunca ultrapassa
            sua disponibilidade.
          </p>
        </div>
      ) : null}
      {data.history.length ? (
        <div className="mt-2">
          <button
            type="button"
            className="text-sm underline"
            onClick={() => setShowHistory((h) => !h)}
            aria-expanded={showHistory}
          >
            {showHistory ? 'Ocultar' : 'Ver'} histórico de versões ({data.history.length})
          </button>
          {showHistory ? (
            <ol className="mt-1 flex flex-col gap-1 text-sm">
              {data.history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2 border-b border-outline/40 py-1">
                  <strong>v{h.version}</strong>
                  <StatusBadge tone={h.status === 'active' ? 'success' : 'future'}>
                    {h.status === 'active' ? 'Ativa' : 'Arquivada'}
                  </StatusBadge>
                  <span>{MODE_LABEL[h.mode as PlanModeId].label}</span>
                  <span className="text-muted">
                    {date(h.approvedAt)}
                    {h.archivedAt ? ` → ${date(h.archivedAt)}` : ''} · {fmtMinutes(h.weeklyMinutes)}/sem
                  </span>
                  {h.note ? <em className="text-muted">“{h.note}”</em> : null}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Distribuição em uso no Planejador: plano ativo (fatias aplicadas à disponibilidade atual) ou a proposta. */
export function plannedFrom(data: PlansDto | undefined, weekly: number) {
  const src: PlanDto | null = data?.active ?? data?.proposal ?? null;
  if (!src) return [];
  return src.subjects.map((s) => ({
    id: s.id,
    name: s.name,
    weight: null,
    questions: null,
    topics: 0,
    share: s.share,
    weeklyMinutes: data?.active ? Math.floor((s.share * weekly) / 5) * 5 : s.weeklyMinutes,
    priority: s.priority,
    reasons: s.reasons,
  }));
}
