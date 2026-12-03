import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  OracleConversationDto,
  OracleMessageDto,
  OracleSendResultDto,
  OracleStatusDto,
} from '@shared/api';
import { ORACLE_MESSAGE_MAX } from '@shared/schemas/oracle';
import { api, errorMessage } from '@/lib/api';
import { useDashboard, useSession } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState, Skeleton, useToast } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { cn } from '@/lib/cn';
import { SafeMarkdown } from './SafeMarkdown';

const oracleKeys = {
  status: ['oracle', 'status'] as const,
  list: ['oracle', 'conversations'] as const,
  conv: (id: string) => ['oracle', 'conversation', id] as const,
};

interface ConversationDetail {
  conversation: OracleConversationDto;
  messages: OracleMessageDto[];
}

function suggestions(
  contest: { agency: string; boardName: string | null } | null,
): Array<{ icon: IconName; label: string; prompt: string }> {
  return [
    {
      icon: 'books',
      label: 'Explicar um conceito',
      prompt: 'Explique, do básico ao avançado e com exemplos, o conceito de ',
    },
    {
      icon: 'calendar',
      label: 'Organizar minha semana',
      prompt: 'Com base na minha disponibilidade semanal, como posso organizar meus estudos nesta semana?',
    },
    {
      icon: 'scroll',
      label: contest?.boardName ? `Estilo da banca ${contest.boardName}` : 'Como estudar pelo edital',
      prompt: contest?.boardName
        ? `Quais características gerais costumam aparecer nas questões da banca ${contest.boardName}? Diga o que é conhecimento geral e o que eu preciso conferir em provas oficiais.`
        : 'Como devo ler e estudar um edital de concurso público para montar minha preparação?',
    },
    {
      icon: 'cycle',
      label: 'Técnicas de revisão',
      prompt:
        'Quais técnicas de revisão e memorização funcionam melhor para concursos públicos, e como aplicá-las?',
    },
  ];
}

function timeLabel(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

function Message({ m, hero }: { m: OracleMessageDto; hero: React.ReactNode }) {
  const mine = m.role === 'user';
  return (
    <li className={cn('flex gap-2', mine ? 'flex-row-reverse' : 'flex-row')}>
      <span
        className="mt-1 hidden h-12 w-12 shrink-0 items-center justify-center border-2 border-outline bg-surface sm:flex"
        aria-hidden="true"
      >
        {mine ? hero : <OracleSprite scale={1.5} />}
      </span>
      <div
        className={cn(
          'max-w-[min(100%,46rem)] min-w-0 border-2 px-3 py-2 break-words',
          mine
            ? 'border-blue-dark bg-[#dbe8f7] text-ink'
            : 'border-violet-dark bg-[#fbf3de] text-ink shadow-[3px_3px_0_0_var(--color-outline)]',
        )}
      >
        <p className="sr-only">{mine ? 'Você disse:' : 'O Oráculo respondeu:'}</p>
        {mine ? <p className="whitespace-pre-wrap">{m.content}</p> : <SafeMarkdown text={m.content} />}
        {m.truncated ? (
          <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-ruby-dark">
            <PixelIcon name="warning" size={14} /> Resposta interrompida pelo limite de tamanho. Peça
            “continue” para seguir.
          </p>
        ) : null}
        <p className="mt-1 text-right text-[0.7rem] text-ink-soft">{timeLabel(m.createdAt)}</p>
      </div>
    </li>
  );
}

function Unavailable({ status, isAdmin }: { status: OracleStatusDto; isAdmin: boolean }) {
  return (
    <PixelPanel variant="violet" className="mx-auto max-w-2xl">
      <EmptyState
        art={<OracleSprite scale={5} title="O Oráculo adormecido" />}
        title="O Oráculo está adormecido"
        description={
          isAdmin ? (
            <>
              {status.reason === 'no_key'
                ? 'Cadastre a chave da Gemini em Administração › Configurações.'
                : 'Escolha o modelo Gemini ativo em Administração › Configuração do servidor.'}{' '}
              As chaves ficam cifradas no servidor e nunca chegam ao navegador.
            </>
          ) : (
            'O administrador ainda não configurou a inteligência artificial da plataforma. Volte em breve.'
          )
        }
        action={
          isAdmin ? (
            <PixelLinkButton to="/admin" variant="ai" icon="gear">
              Abrir administração
            </PixelLinkButton>
          ) : null
        }
      />
    </PixelPanel>
  );
}

export function OraclePage() {
  useDocumentTitle('Oráculo IA');
  const toast = useToast();
  const qc = useQueryClient();
  const session = useSession();
  const dashboard = useDashboard();
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<OracleConversationDto | null>(null);
  const listEnd = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const status = useQuery({
    queryKey: oracleKeys.status,
    queryFn: () => api<OracleStatusDto>('/api/oracle/status'),
  });
  const list = useQuery({
    queryKey: oracleKeys.list,
    queryFn: () => api<OracleConversationDto[]>('/api/oracle/conversations'),
    enabled: status.data?.available === true,
  });
  const conv = useQuery({
    queryKey: oracleKeys.conv(activeId ?? ''),
    queryFn: () => api<ConversationDetail>(`/api/oracle/conversations/${encodeURIComponent(activeId!)}`),
    enabled: !!activeId && status.data?.available === true,
  });

  const send = useMutation({
    mutationFn: (content: string) =>
      api<OracleSendResultDto>('/api/oracle/messages', {
        method: 'POST',
        body: { content, ...(activeId ? { conversationId: activeId } : {}) },
      }),
    onMutate: (content) => {
      setPending(content);
      setDraft('');
    },
    onSuccess: (r) => {
      qc.setQueryData<ConversationDetail>(oracleKeys.conv(r.conversationId), (old) =>
        old ? { ...old, messages: [...old.messages, r.userMessage, r.reply] } : old,
      );
      void qc.invalidateQueries({ queryKey: oracleKeys.conv(r.conversationId) });
      void qc.invalidateQueries({ queryKey: oracleKeys.list });
      if (r.conversationId !== activeId) setParams({ c: r.conversationId });
    },
    onError: (e, content) => {
      setDraft(content); // devolve o texto para não perder a pergunta
      toast.push('error', errorMessage(e));
    },
    onSettled: () => {
      setPending(null);
      inputRef.current?.focus();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      api<{ deleted: boolean }>(`/api/oracle/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: (_r, id) => {
      toast.push('success', 'Conversa apagada.');
      qc.removeQueries({ queryKey: oracleKeys.conv(id) });
      void qc.invalidateQueries({ queryKey: oracleKeys.list });
      if (id === activeId) setParams({});
      setToDelete(null);
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const messages = activeId ? (conv.data?.messages ?? []) : [];
  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [messages.length, pending]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const content = draft.trim();
    if (content.length < 2 || send.isPending) return;
    send.mutate(content);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };

  const hero = dashboard.data?.hero;
  const heroIcon = hero ? (
    <HeroPortrait
      avatar={hero.avatar}
      display={hero.avatarDisplay}
      photoVersion={hero.photoUpdatedAt}
      size={44}
      spriteScale={1}
    />
  ) : (
    <PixelIcon name="helmet" size={32} />
  );
  const contest = dashboard.data?.primaryContest ?? null;
  const isAdmin = session.data?.user?.role === 'admin';

  const header = (
    <PageHeader
      icon="wizard"
      title="Oráculo IA"
      subtitle="Seu mentor arcano: tira dúvidas, explica conceitos e orienta a jornada."
      breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Oráculo IA' }]}
    />
  );

  if (status.isLoading)
    return (
      <>
        {header}
        <LoadingState label="Despertando o Oráculo…" />
      </>
    );
  if (status.isError || !status.data)
    return (
      <>
        {header}
        <PixelPanel>
          <ErrorState message={errorMessage(status.error)} onRetry={() => status.refetch()} />
        </PixelPanel>
      </>
    );
  if (!status.data.available)
    return (
      <>
        {header}
        <Unavailable status={status.data} isAdmin={isAdmin} />
      </>
    );

  const empty = !activeId && !pending;
  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside
          className="order-2 flex min-w-0 flex-col gap-4 lg:order-none"
          aria-label="Conversas com o Oráculo"
        >
          <PixelPanel
            variant="violet"
            className="hidden lg:block"
            bodyClassName="flex flex-col items-center gap-2 text-center"
          >
            <OracleSprite scale={4} title="O Oráculo, mago mentor" />
            <p className="font-display text-lg font-bold text-gold">O Oráculo</p>
            <StatusBadge tone="success">Desperto</StatusBadge>
            <p className="text-xs text-muted">Modelo: {status.data.model}</p>
          </PixelPanel>
          <PixelPanel
            title="Pergaminhos"
            icon="scroll"
            action={
              <PixelButton
                size="sm"
                variant="ai"
                icon="quill"
                onClick={() => setParams({})}
                disabled={!activeId}
              >
                Nova
              </PixelButton>
            }
          >
            {list.isLoading ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            ) : list.isError ? (
              <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
            ) : !list.data?.length ? (
              <p className="text-sm text-muted">Nenhuma conversa ainda. Faça sua primeira pergunta.</p>
            ) : (
              <ul className="flex max-h-[420px] flex-col gap-1 overflow-y-auto">
                {list.data.map((c) => (
                  <li key={c.id} className="group flex items-stretch">
                    <Link
                      to={`?c=${encodeURIComponent(c.id)}`}
                      aria-current={c.id === activeId ? 'page' : undefined}
                      className={cn(
                        'min-w-0 flex-1 border-2 px-2 py-1.5 text-sm',
                        c.id === activeId
                          ? 'border-gold bg-surface-2 text-gold'
                          : 'border-transparent hover:border-surface-3 hover:bg-surface-2',
                      )}
                    >
                      <span className="block truncate font-semibold">{c.title}</span>
                      <span className="text-[0.7rem] text-muted">{timeLabel(c.updatedAt)}</span>
                    </Link>
                    <button
                      type="button"
                      className="px-1.5 opacity-60 hover:opacity-100 focus-visible:opacity-100"
                      aria-label={`Apagar a conversa “${c.title}”`}
                      onClick={() => setToDelete(c)}
                    >
                      <PixelIcon name="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PixelPanel>
        </aside>

        <ParchmentCard
          title={activeId ? (conv.data?.conversation.title ?? 'Conversa') : 'Nova consulta'}
          icon="wizard"
          ribbon="violet"
          className="flex min-h-[560px] min-w-0 flex-col"
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              className="max-h-[58vh] min-h-[280px] flex-1 overflow-y-auto pr-1"
              aria-live="polite"
              aria-busy={send.isPending}
            >
              {activeId && conv.isLoading ? (
                <LoadingState label="Abrindo o pergaminho…" />
              ) : activeId && conv.isError ? (
                <ErrorState message={errorMessage(conv.error)} onRetry={() => conv.refetch()} />
              ) : empty ? (
                <div className="flex flex-col items-center gap-4 py-4 text-center">
                  <OracleSprite scale={3} />
                  <p className="max-w-xl">
                    <strong className="font-display text-lg">
                      Saudações, {hero?.displayName ?? 'aventureiro'}!
                    </strong>
                    <br />
                    Pergunte sobre conteúdos, estratégias de estudo ou como interpretar o edital
                    {contest ? (
                      <>
                        {' '}
                        de <strong>{contest.agency}</strong>
                      </>
                    ) : null}
                    .
                  </p>
                  <ul className="grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                    {suggestions(contest).map((s) => (
                      <li key={s.label}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 border-2 border-parchment-3 bg-[#fbf3de] px-3 py-2 text-left font-semibold hover:border-violet-dark hover:bg-[#f3ecff]"
                          onClick={() => {
                            setDraft(s.prompt);
                            inputRef.current?.focus();
                          }}
                        >
                          <PixelIcon name={s.icon} size={24} /> {s.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <ol className="flex flex-col gap-3">
                  {messages.map((m) => (
                    <Message key={m.id} m={m} hero={heroIcon} />
                  ))}
                  {pending ? (
                    <>
                      <Message
                        m={{
                          id: 'pending',
                          role: 'user',
                          content: pending,
                          createdAt: new Date().toISOString(),
                          truncated: false,
                        }}
                        hero={heroIcon}
                      />
                      <li className="flex items-center gap-2 text-violet-dark">
                        <OracleSprite scale={1.5} />
                        <span className="font-display animate-pulse motion-reduce:animate-none">
                          O Oráculo consulta os astros…
                        </span>
                      </li>
                    </>
                  ) : null}
                </ol>
              )}
              <div ref={listEnd} />
            </div>

            <form onSubmit={submit} className="mt-3 border-t-2 border-parchment-3 pt-3">
              <label htmlFor="oracle-input" className="sr-only">
                Sua pergunta ao Oráculo
              </label>
              <textarea
                id="oracle-input"
                ref={inputRef}
                className="pixel-input min-h-[84px] w-full resize-y"
                value={draft}
                maxLength={ORACLE_MESSAGE_MAX}
                placeholder="Escreva sua dúvida… (Enter envia, Shift+Enter quebra linha)"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
                disabled={send.isPending}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-ink-soft">
                  {draft.length}/{ORACLE_MESSAGE_MAX} · Respostas geradas por IA podem conter erros: confira
                  leis e o edital oficial. O Oráculo não revela respostas de avaliações.
                </p>
                <PixelButton
                  type="submit"
                  variant="ai"
                  icon="star"
                  loading={send.isPending}
                  disabled={draft.trim().length < 2}
                >
                  Consultar
                </PixelButton>
              </div>
            </form>
          </div>
        </ParchmentCard>
      </div>

      <ConfirmDialog
        open={!!toDelete}
        title="Apagar conversa?"
        description={`A conversa “${toDelete?.title ?? ''}” e todas as mensagens serão excluídas definitivamente.`}
        confirmLabel="Apagar"
        loading={remove.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
      />
    </>
  );
}
