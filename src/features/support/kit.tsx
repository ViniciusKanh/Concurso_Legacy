/** Peças compartilhadas da Central de Atendimento (usuário e equipe). */
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type {
  SupportCategoryDto,
  SupportPriorityDto,
  SupportStatusDto,
  TicketDetailDto,
  TicketSummaryDto,
} from '@shared/api';
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  SLA_HOURS,
  STATUS_LABEL,
  SUPPORT_CATEGORIES,
  SUPPORT_PRIORITIES,
} from '@shared/domain/support';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSupportAction } from '@/lib/support';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { PixelButton } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Overlay';
import { FormField, Input, Select } from '@/components/ui/Form';
import { CHART, relTime } from '@/components/ui/Board';
import { useScene } from '@/lib/themeAssets';

export const CATEGORY_ICON: Record<SupportCategoryDto, IconName> = {
  aulas: 'openbook',
  plano: 'calendar',
  edital: 'scroll',
  conta: 'user',
  bug: 'warning',
  outro: 'info',
};
export const CATEGORY_COLOR: Record<SupportCategoryDto, string> = {
  aulas: CHART.violet,
  plano: CHART.blue,
  edital: CHART.emerald,
  conta: CHART.gold,
  bug: CHART.ruby,
  outro: CHART.slate,
};
export const PRIORITY_COLOR: Record<SupportPriorityDto, string> = {
  alta: 'bg-ruby text-parchment',
  media: 'bg-gold text-ink',
  baixa: 'bg-blue text-ink',
};
const STATUS_STYLE: Record<SupportStatusDto, string> = {
  aberto: 'bg-violet-dark text-parchment',
  em_atendimento: 'bg-blue-dark text-parchment',
  aguardando_usuario: 'bg-[#7a3fa8] text-parchment',
  resolvido: 'bg-emerald-dark text-parchment',
  cancelado: 'bg-ruby-dark text-parchment',
};

export function PriorityBadge({ p }: { p: SupportPriorityDto }) {
  return (
    <span
      className={cn(
        'inline-block min-w-14 border-2 border-outline px-1.5 text-center text-xs font-bold',
        PRIORITY_COLOR[p],
      )}
    >
      {PRIORITY_LABEL[p]}
    </span>
  );
}

export function TicketStatus({ s, overdue }: { s: SupportStatusDto; overdue?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 border-2 border-outline px-1.5 text-xs font-bold whitespace-nowrap',
        overdue && s === 'aberto' ? 'bg-ruby-dark text-parchment' : STATUS_STYLE[s],
      )}
    >
      {s === 'resolvido' ? '✓ ' : ''}
      {overdue && s === 'aberto' ? 'Atrasado (SLA)' : STATUS_LABEL[s]}
    </span>
  );
}

/** Saúde do SLA de 1ª resposta: 100% quando respondido no prazo; senão o quanto do prazo ainda resta. */
export function slaHealth(t: TicketSummaryDto): number {
  if (t.firstResponseAt) return t.slaUsage <= 1 ? 1 : 0;
  if (t.status === 'cancelado') return 1;
  return Math.max(0, 1 - t.slaUsage);
}

export function SlaBar({ t }: { t: TicketSummaryDto }) {
  const v = slaHealth(t);
  const color = v >= 0.6 ? CHART.emerald : v >= 0.3 ? CHART.gold : CHART.ruby;
  const meta = SLA_HOURS[t.priority].firstResponse;
  return (
    <span
      className="flex items-center gap-1.5"
      title={`Meta de 1ª resposta: ${meta} h (${PRIORITY_LABEL[t.priority].toLowerCase()})`}
    >
      <span
        className="relative h-3 w-16 border-2 border-outline bg-night-deep"
        role="img"
        aria-label={`SLA ${Math.round(v * 100)}%`}
      >
        <span className="absolute inset-y-0 left-0" style={{ width: `${v * 100}%`, background: color }} />
      </span>
      <span className="w-9 text-right font-display text-xs font-bold">{Math.round(v * 100)}%</span>
    </span>
  );
}

/** Tabela de chamados (lista do usuário e da equipe). */
export function TicketsTable({
  tickets,
  hrefFor,
  staff,
  empty,
}: {
  tickets: TicketSummaryDto[];
  hrefFor: (t: TicketSummaryDto) => string;
  staff?: boolean;
  empty?: string;
}) {
  if (!tickets.length)
    return <p className="py-6 text-center text-sm text-ink-soft">{empty ?? 'Nenhum chamado por aqui.'}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b-2 border-parchment-3 text-left font-display">
            <th className="py-1 pr-2"># Ticket</th>
            <th className="py-1 pr-2">Assunto</th>
            {staff ? <th className="py-1 pr-2">Solicitante</th> : <th className="py-1 pr-2">Categoria</th>}
            <th className="py-1 pr-2">Prioridade</th>
            <th className="py-1 pr-2">Status</th>
            <th className="py-1 pr-2">Última atualização</th>
            <th className="py-1 pr-2">SLA</th>
            <th className="py-1 text-center">Ações</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.id} className="border-b border-parchment-3/70 hover:bg-gold/15">
              <td className="py-1.5 pr-2 font-display font-bold whitespace-nowrap">{t.code}</td>
              <td className="max-w-[260px] truncate py-1.5 pr-2 font-semibold">{t.subject}</td>
              {staff ? (
                <td className="py-1.5 pr-2">{t.userName ?? 'Conta excluída'}</td>
              ) : (
                <td className="py-1.5 pr-2">
                  <span className="inline-flex items-center gap-1.5">
                    <PixelIcon name={CATEGORY_ICON[t.category]} size={18} />
                    {CATEGORY_LABEL[t.category]}
                  </span>
                </td>
              )}
              <td className="py-1.5 pr-2">
                <PriorityBadge p={t.priority} />
              </td>
              <td className="py-1.5 pr-2">
                <TicketStatus s={t.status} overdue={!t.firstResponseAt && t.slaUsage > 1} />
              </td>
              <td className="py-1.5 pr-2 whitespace-nowrap">{relTime(t.lastActivityAt)}</td>
              <td className="py-1.5 pr-2">
                <SlaBar t={t} />
              </td>
              <td className="py-1.5 text-center">
                <Link
                  to={hrefFor(t)}
                  className="inline-flex h-8 w-8 items-center justify-center border-2 border-transparent hover:border-outline hover:bg-gold/40"
                  aria-label={`Abrir chamado ${t.code}`}
                >
                  <PixelIcon name="eye" size={20} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cena do atendimento (pixel art original). */
export function SupportScene({ className }: { className?: string }) {
  const bg = useScene('support');
  return (
    <div
      aria-hidden="true"
      className={cn('border-2 border-outline bg-cover bg-center', className)}
      style={{ backgroundImage: `url(${bg.url})`, imageRendering: bg.rendering }}
    />
  );
}

/** Formulário de nova solicitação (modal). */
export function NewTicketModal({
  open,
  onClose,
  initialCategory = 'aulas',
}: {
  open: boolean;
  onClose: () => void;
  initialCategory?: SupportCategoryDto;
}) {
  const nav = useNavigate();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportCategoryDto>(initialCategory);
  const [priority, setPriority] = useState<SupportPriorityDto>('media');
  const [message, setMessage] = useState('');
  const create = useSupportAction(
    (body: object) => api<TicketDetailDto>('/api/support/tickets', { body }),
    (t) => `Chamado ${t.code} aberto. Você receberá a resposta por aqui e por e-mail.`,
    (t) => {
      onClose();
      setSubject('');
      setMessage('');
      nav(`/app/suporte/chamados/${t.id}`);
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ subject, category, priority, message });
  };
  return (
    <Modal open={open} onClose={onClose} title="Nova solicitação">
      <form onSubmit={submit} className="frame frame-parchment flex flex-col gap-3">
        <FormField label="Assunto" required hint="Resuma em uma frase (5 a 140 caracteres).">
          {(f) => (
            <Input
              id={f.id}
              aria-describedby={f.describedBy}
              value={subject}
              minLength={5}
              maxLength={140}
              required
              onChange={(e) => setSubject(e.target.value)}
            />
          )}
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Categoria" required>
            {(f) => (
              <Select
                id={f.id}
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportCategoryDto)}
              >
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABEL[c]}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label="Prioridade" hint={`Alta: responde em até ${SLA_HOURS.alta.firstResponse} h.`}>
            {(f) => (
              <Select
                id={f.id}
                aria-describedby={f.describedBy}
                value={priority}
                onChange={(e) => setPriority(e.target.value as SupportPriorityDto)}
              >
                {SUPPORT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABEL[p]} (1ª resposta em até {SLA_HOURS[p].firstResponse} h)
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>
        <FormField
          label="Mensagem"
          required
          hint="Conte o que aconteceu e onde. Não envie senhas nem documentos pessoais."
        >
          {(f) => (
            <textarea
              id={f.id}
              aria-describedby={f.describedBy}
              className="pixel-input min-h-32"
              value={message}
              minLength={10}
              maxLength={5000}
              required
              onChange={(e) => setMessage(e.target.value)}
            />
          )}
        </FormField>
        <div className="flex flex-wrap justify-end gap-2">
          <PixelButton type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </PixelButton>
          <PixelButton type="submit" icon="plus" loading={create.isPending}>
            Abrir solicitação
          </PixelButton>
        </div>
      </form>
    </Modal>
  );
}

/** Rótulo de fila P1/P2/P3. */
export function QueueTag({ p }: { p: SupportPriorityDto }) {
  const n = p === 'alta' ? 1 : p === 'media' ? 2 : 3;
  return (
    <span className={cn('border-2 border-outline px-1 font-display text-xs font-bold', PRIORITY_COLOR[p])}>
      P{n}
    </span>
  );
}
