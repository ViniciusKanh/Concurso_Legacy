/**
 * Chamado: conversa com a equipe. O usuário responde, cancela e avalia; a equipe (staff) responde,
 * escreve notas internas e altera status, prioridade e responsável.
 */
import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import type { SupportPriorityDto, SupportStatusDto, TicketDetailDto } from '@shared/api';
import {
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  SLA_HOURS,
  STATUS_LABEL,
  SUPPORT_PRIORITIES,
  SUPPORT_STATUSES,
} from '@shared/domain/support';
import { api, errorMessage } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSupportAction, useTicket } from '@/lib/support';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Checkbox, Select } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { BoardTitle, Panel, relTime } from '@/components/ui/Board';
import { CATEGORY_ICON, PriorityBadge, SlaBar, TicketStatus } from './kit';

export function TicketPage({ staff = false }: { staff?: boolean }) {
  const { id = '' } = useParams();
  const q = useTicket(id, staff);
  useDocumentTitle(q.data ? `${q.data.code} — Chamado` : 'Chamado');
  if (q.isLoading) return <Skeleton className="h-[520px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  return <Ticket t={q.data} staff={staff} />;
}

function Ticket({ t, staff }: { t: TicketDetailDto; staff: boolean }) {
  const base = staff ? `/api/admin/support/tickets/${t.id}` : `/api/support/tickets/${t.id}`;
  const session = useSession();
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [nextStatus, setNextStatus] = useState<'aguardando_usuario' | 'em_atendimento' | 'resolvido'>(
    'aguardando_usuario',
  );
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const reply = useSupportAction(
    (b: object) => api<TicketDetailDto>(`${base}/messages`, { body: b }),
    internal ? 'Nota interna registrada.' : 'Mensagem enviada.',
    () => setBody(''),
  );
  const update = useSupportAction(
    (b: object) => api<TicketDetailDto>(base, { method: 'PATCH', body: b }),
    'Chamado atualizado.',
  );
  const cancel = useSupportAction(
    () => api<TicketDetailDto>(`${base}/cancel`, { body: {} }),
    'Chamado cancelado.',
    () => setConfirmCancel(false),
  );
  const rate = useSupportAction(
    (b: object) => api<TicketDetailDto>(`${base}/rate`, { body: b }),
    'Obrigado pela avaliação!',
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    reply.mutate(staff ? { body, internal, ...(internal ? {} : { status: nextStatus }) } : { body });
  };
  const open = ['aberto', 'em_atendimento', 'aguardando_usuario'].includes(t.status);
  const meId = session.data?.user?.id;

  return (
    <>
      <BoardTitle
        icon="ticket"
        title={t.code}
        subtitle={t.subject}
        right={
          <PixelLinkButton
            to={staff ? '/admin/operacoes' : '/app/suporte/chamados'}
            variant="ghost"
            icon="arrowleft"
            size="sm"
          >
            Voltar
          </PixelLinkButton>
        }
      />
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Panel tone="parchment" icon="chat" title="Conversa">
          <ol className="flex flex-col gap-2">
            {t.messages.map((m) =>
              m.role === 'system' ? (
                <li key={m.id} className="text-center text-xs text-ink-soft">
                  — {m.body} · {relTime(m.createdAt)} —
                </li>
              ) : (
                <li
                  key={m.id}
                  className={cn(
                    'max-w-[85%] border-2 border-outline p-2',
                    m.internal
                      ? 'self-center border-dashed bg-gold/25'
                      : m.role === 'staff'
                        ? 'self-start bg-[#dde8f6]'
                        : 'self-end bg-paper-soft',
                  )}
                >
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-bold">
                    <PixelIcon name={m.role === 'staff' ? 'headset' : 'user'} size={16} />
                    {m.role === 'staff' ? `${m.authorName ?? 'Equipe'} (equipe)` : (m.authorName ?? 'Você')}
                    {m.internal ? ' · nota interna' : ''}
                    <span className="ml-auto font-normal text-ink-soft">{relTime(m.createdAt)}</span>
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{m.body}</p>
                </li>
              ),
            )}
          </ol>

          {t.status !== 'cancelado' ? (
            <form onSubmit={submit} className="mt-3 flex flex-col gap-2 border-t-2 border-parchment-3 pt-3">
              <label className="font-semibold" htmlFor="resposta">
                {staff
                  ? 'Responder ao solicitante'
                  : t.status === 'resolvido'
                    ? 'Ainda precisa de ajuda? Responda para reabrir'
                    : 'Sua mensagem'}
              </label>
              <textarea
                id="resposta"
                className="pixel-input min-h-28"
                value={body}
                minLength={2}
                maxLength={5000}
                required
                onChange={(e) => setBody(e.target.value)}
              />
              <div className="flex flex-wrap items-center gap-3">
                {staff ? (
                  <>
                    <Checkbox
                      label="Nota interna (o solicitante não vê)"
                      checked={internal}
                      onChange={(e) => setInternal(e.target.checked)}
                    />
                    {!internal ? (
                      <label className="flex items-center gap-2 text-sm">
                        Depois de enviar:
                        <Select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value as typeof nextStatus)}
                          className="w-auto"
                        >
                          <option value="aguardando_usuario">Aguardar resposta</option>
                          <option value="em_atendimento">Manter em atendimento</option>
                          <option value="resolvido">Marcar como resolvido</option>
                        </Select>
                      </label>
                    ) : null}
                  </>
                ) : null}
                <PixelButton type="submit" icon="chat" loading={reply.isPending} className="ml-auto">
                  Enviar
                </PixelButton>
              </div>
            </form>
          ) : null}

          {!staff && t.status === 'resolvido' && !t.rating ? (
            <div className="mt-3 border-2 border-gold-dark bg-gold/20 p-3">
              <p className="font-display font-bold">Como foi o atendimento?</p>
              <div className="my-2 flex gap-1" role="radiogroup" aria-label="Nota de 1 a 5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rating === n}
                    aria-label={`${n} estrela${n > 1 ? 's' : ''}`}
                    onClick={() => setRating(n)}
                    className="p-0.5"
                  >
                    <PixelIcon name="star" size={28} className={n <= rating ? '' : 'opacity-30 grayscale'} />
                  </button>
                ))}
              </div>
              <textarea
                aria-label="Comentário (opcional)"
                placeholder="Comentário (opcional)"
                className="pixel-input min-h-16"
                maxLength={1000}
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
              />
              <PixelButton
                variant="gold"
                icon="star"
                className="mt-2"
                disabled={!rating}
                loading={rate.isPending}
                onClick={() =>
                  rate.mutate({ rating, ...(ratingComment.trim() ? { comment: ratingComment.trim() } : {}) })
                }
              >
                Enviar avaliação
              </PixelButton>
            </div>
          ) : null}
        </Panel>

        <aside className="flex flex-col gap-3">
          <Panel icon="info" title="Detalhes">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted">Status</dt>
              <dd>
                <TicketStatus s={t.status} overdue={!t.firstResponseAt && t.slaUsage > 1} />
              </dd>
              <dt className="text-muted">Prioridade</dt>
              <dd>
                <PriorityBadge p={t.priority} />
              </dd>
              <dt className="text-muted">Categoria</dt>
              <dd className="flex items-center gap-1">
                <PixelIcon name={CATEGORY_ICON[t.category]} size={18} />
                {CATEGORY_LABEL[t.category]}
              </dd>
              <dt className="text-muted">Aberto</dt>
              <dd>{new Date(t.createdAt).toLocaleString('pt-BR')}</dd>
              <dt className="text-muted">Responsável</dt>
              <dd>{t.assigneeName ?? 'Aguardando a equipe'}</dd>
              <dt className="text-muted">SLA 1ª resp.</dt>
              <dd>
                <SlaBar t={t} />
                <span className="text-xs text-muted">Meta: {SLA_HOURS[t.priority].firstResponse} h</span>
              </dd>
              {staff ? (
                <>
                  <dt className="text-muted">Solicitante</dt>
                  <dd>{t.userName ?? 'Conta excluída'}</dd>
                  <dt className="text-muted">Página</dt>
                  <dd className="break-all">{t.contextPath ?? '—'}</dd>
                </>
              ) : null}
              {t.rating ? (
                <>
                  <dt className="text-muted">Avaliação</dt>
                  <dd>
                    {t.rating}/5{t.ratingComment ? ` — “${t.ratingComment}”` : ''}
                  </dd>
                </>
              ) : null}
            </dl>
          </Panel>
          {staff ? (
            <Panel icon="gear" title="Gestão">
              <div className="flex flex-col gap-2 text-sm">
                <label className="flex flex-col gap-1">
                  Status
                  <Select
                    value={t.status}
                    onChange={(e) => update.mutate({ status: e.target.value as SupportStatusDto })}
                  >
                    {SUPPORT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="flex flex-col gap-1">
                  Prioridade
                  <Select
                    value={t.priority}
                    onChange={(e) => update.mutate({ priority: e.target.value as SupportPriorityDto })}
                  >
                    {SUPPORT_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABEL[p]}
                      </option>
                    ))}
                  </Select>
                </label>
                {meId ? (
                  <PixelButton
                    variant="secondary"
                    icon="user"
                    loading={update.isPending}
                    onClick={() => update.mutate({ assigneeId: t.assigneeId === meId ? null : meId })}
                  >
                    {t.assigneeId === meId ? 'Soltar chamado' : 'Assumir chamado'}
                  </PixelButton>
                ) : null}
              </div>
            </Panel>
          ) : open ? (
            <PixelButton variant="danger" icon="close" onClick={() => setConfirmCancel(true)}>
              Cancelar chamado
            </PixelButton>
          ) : null}
        </aside>
      </div>
      <ConfirmDialog
        open={confirmCancel}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => cancel.mutate(undefined)}
        loading={cancel.isPending}
        title="Cancelar chamado?"
        description="O chamado será encerrado sem resposta. Se precisar de ajuda depois, abra uma nova solicitação."
        confirmLabel="Cancelar chamado"
      />
    </>
  );
}
