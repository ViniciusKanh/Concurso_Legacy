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
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState, Skeleton, useToast } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { cn } from '@/lib/cn';
import { SafeMarkdown } from './SafeMarkdown';
import { useSyllabus } from '@/lib/syllabus';
import { useScene } from '@/lib/themeAssets';

const oracleKeys = {
  status: ['oracle', 'status'] as const,
  list: ['oracle', 'conversations'] as const,
  conv: (id: string) => ['oracle', 'conversation', id] as const,
};

interface ConversationDetail {
  conversation: OracleConversationDto;
  messages: OracleMessageDto[];
}

const QUICK_ACTIONS: Array<{ icon: IconName; label: string; prompt: (topic: string) => string }> = [
  {
    icon: 'books',
    label: 'Explicar um conceito',
    prompt: (t) => `Explique, do básico ao avançado e com exemplos de prova, ${t}.`,
  },
  {
    icon: 'scroll',
    label: 'Resumir um conteúdo',
    prompt: (t) => `Faça um resumo estruturado (tópicos, conceitos-chave e pegadinhas) de ${t}.`,
  },
  {
    icon: 'target',
    label: 'Gerar questões de treino',
    prompt: (t) =>
      `Crie 5 questões inéditas de treino (não oficiais), no estilo da minha banca, sobre ${t}, com gabarito comentado ao final.`,
  },
  {
    icon: 'calendar',
    label: 'Criar plano de estudo',
    prompt: (t) =>
      `Monte um roteiro de estudo em etapas para dominar ${t}, considerando minha disponibilidade semanal.`,
  },
  {
    icon: 'map',
    label: 'Elaborar mapa mental',
    prompt: (t) => `Elabore um mapa mental em tópicos hierárquicos (texto) de ${t}.`,
  },
];

const FOLLOW_UPS: Array<{ icon: IconName; label: string; prompt: string }> = [
  {
    icon: 'map',
    label: 'Gerar mapa mental',
    prompt: 'Transforme a resposta anterior em um mapa mental em tópicos hierárquicos.',
  },
  {
    icon: 'scroll',
    label: 'Resumo da aula',
    prompt: 'Faça um resumo curto da resposta anterior, com os pontos que mais caem em prova.',
  },
  {
    icon: 'target',
    label: 'Questões da banca',
    prompt:
      'Crie 3 questões de treino (inéditas) sobre o tema anterior, no estilo da minha banca, com gabarito comentado.',
  },
  {
    icon: 'star',
    label: 'Aprofundar tema',
    prompt: 'Aprofunde o tema anterior: exceções, jurisprudência ou detalhes avançados e erros comuns.',
  },
];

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
            : 'border-violet-dark bg-paper-soft text-ink shadow-[3px_3px_0_0_var(--color-outline)]',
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
  const libraryBg = useScene('library');
  useDocumentTitle('Oráculo — Professor IA');
  const toast = useToast();
  const qc = useQueryClient();
  const session = useSession();
  const dashboard = useDashboard();
  const syllabus = useSyllabus();
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');
  // Pergunta e disciplina podem chegar prontas de outras telas (?q= e ?d=).
  const [draft, setDraft] = useState(() => params.get('q') ?? '');
  const [subjectId, setSubjectId] = useState(() => params.get('d') ?? '');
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

  const subjects = syllabus.data?.subjects ?? [];
  const subject = subjects.find((s) => s.id === subjectId) ?? null;
  const focus = subject ? `"${subject.name}"` : 'o conteúdo que eu escolher';

  const send = useMutation({
    mutationFn: (content: string) =>
      api<OracleSendResultDto>('/api/oracle/messages', {
        method: 'POST',
        body: {
          content,
          ...(activeId ? { conversationId: activeId } : {}),
          ...(subject ? { subjectId: subject.id } : {}),
        },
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
      setDraft(content);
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

  const ask = (content: string) => {
    const c = content.trim();
    if (c.length < 2 || send.isPending) return;
    send.mutate(c);
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    ask(draft);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  };
  const prefill = (text: string) => {
    setDraft(text);
    inputRef.current?.focus();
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
  // Sugestões: tópicos reais do edital (disciplina em foco ou as primeiras do programa).
  const suggestionTopics = (subject ? [subject] : subjects)
    .flatMap((s) => s.topics.slice(0, 2).map((t) => ({ s, t })))
    .slice(0, 4);

  const header = (
    <header className="frame frame-gold-night mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-violet-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="wizard" size={36} />
        </span>
        <h1 className="text-2xl font-bold text-gold text-shadow-pixel sm:text-3xl">Oráculo — Professor IA</h1>
      </div>
      <p className="flex items-center gap-2 font-display text-parchment sm:text-lg">
        <PixelIcon name="star" size={20} /> Seu mentor inteligente para concursos públicos
      </p>
    </header>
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
  const lastIsReply = messages.length > 0 && messages[messages.length - 1]!.role === 'model' && !pending;

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
        {/* coluna esquerda: o Oráculo e o contexto */}
        <aside
          className="order-2 flex min-w-0 flex-col gap-4 xl:order-none"
          aria-label="O Oráculo e o contexto ativo"
        >
          <div className="frame frame-gold overflow-hidden p-0">
            <div className="relative h-[190px] overflow-hidden" aria-hidden="true">
              {libraryBg.pixel ? (
                <img
                  src={libraryBg.url}
                  alt=""
                  className="pixelated absolute top-0 h-full max-w-none"
                  style={{ left: '-128%' }}
                />
              ) : (
                <img src={libraryBg.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-center">
                <OracleSprite scale={6} className="drop-shadow-[4px_4px_0_rgb(0_0_0_/_0.5)]" />
              </div>
            </div>
            <div className="frame-parchment frame frame-sm text-center">
              <p className="font-display text-xl font-bold">O Oráculo</p>
              <p className="text-sm">
                Professor IA especializado em concursos públicos. Tire dúvidas, peça explicações, exemplos,
                resumos, questões de treino e estratégias de estudo.
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 border-2 border-outline bg-emerald-dark px-2 py-0.5 text-xs font-bold text-parchment">
                <span
                  className="h-2.5 w-2.5 animate-pulse bg-[#7dff9e] motion-reduce:animate-none"
                  aria-hidden="true"
                />{' '}
                Online · Modelo: {status.data.model}
              </p>
            </div>
          </div>
          <ParchmentCard title="Contexto Ativo" icon="temple" ribbon="violet">
            <ul className="flex flex-col gap-1.5 text-sm">
              <li className="flex items-center gap-2">
                <PixelIcon name="temple" size={18} />
                <span className="min-w-0 flex-1 truncate">
                  <strong>Concurso:</strong>{' '}
                  {contest ? `${contest.agency} — ${contest.positionName}` : 'nenhum'}
                </span>
              </li>
              <li className="flex flex-col gap-1">
                <label htmlFor="oracle-subject" className="flex items-center gap-2 font-semibold">
                  <PixelIcon name="books" size={18} /> Disciplina em foco
                </label>
                <select
                  id="oracle-subject"
                  className="pixel-input min-h-[38px]"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  disabled={!subjects.length}
                >
                  <option value="">
                    {subjects.length ? 'Geral (todas)' : 'Aprove o edital para escolher'}
                  </option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </li>
              <li className="flex items-center gap-2 text-ink-soft">
                <PixelIcon name="cap" size={16} /> Dúvidas de uma aula: use o Oráculo dentro da própria aula
              </li>
            </ul>
            {!subjects.length ? (
              <PixelLinkButton to="/app/editais" size="sm" variant="secondary" icon="scroll" className="mt-2">
                Importar edital
              </PixelLinkButton>
            ) : null}
          </ParchmentCard>
        </aside>

        {/* centro: conversa */}
        <ParchmentCard
          title={activeId ? (conv.data?.conversation.title ?? 'Conversa') : 'Nova consulta'}
          icon="wizard"
          ribbon="violet"
          className="flex min-h-[560px] min-w-0 flex-col"
          action={
            activeId ? (
              <PixelButton size="sm" variant="ai" icon="quill" onClick={() => setParams({})}>
                Nova
              </PixelButton>
            ) : null
          }
        >
          <div
            className="max-h-[62vh] min-h-[320px] flex-1 overflow-y-auto pr-1"
            aria-live="polite"
            aria-busy={send.isPending}
          >
            {activeId && conv.isLoading ? (
              <LoadingState label="Abrindo o pergaminho…" />
            ) : activeId && conv.isError ? (
              <ErrorState message={errorMessage(conv.error)} onRetry={() => conv.refetch()} />
            ) : empty ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <OracleSprite scale={3} />
                <p className="max-w-xl">
                  <strong className="font-display text-lg">Olá, {hero?.displayName ?? 'candidato'}!</strong>
                  <br />
                  Estou aqui para ajudar na sua jornada
                  {contest ? (
                    <>
                      {' '}
                      rumo a <strong>{contest.agency}</strong>
                    </>
                  ) : null}
                  . Sobre qual assunto você gostaria de tirar dúvidas?
                </p>
                {subjects.length ? (
                  <ul className="flex max-w-2xl flex-wrap justify-center gap-1.5">
                    {subjects.slice(0, 6).map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSubjectId(s.id);
                            prefill(`Quais são os pontos mais importantes de ${s.name} para a minha prova?`);
                          }}
                          className="border-2 border-violet-dark bg-[#efe8ff] px-2 py-1 text-sm font-semibold hover:bg-[#e0d4ff]"
                        >
                          {s.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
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
                      <span className="animate-pulse font-display motion-reduce:animate-none">
                        O Oráculo consulta os astros…
                      </span>
                    </li>
                  </>
                ) : null}
              </ol>
            )}
            <div ref={listEnd} />
          </div>
          {lastIsReply ? (
            <ul
              className="mt-2 flex flex-wrap gap-1.5 border-t-2 border-parchment-3 pt-2"
              aria-label="Continuar a partir da resposta"
            >
              {FOLLOW_UPS.map((f) => (
                <li key={f.label}>
                  <button
                    type="button"
                    onClick={() => ask(f.prompt)}
                    disabled={send.isPending}
                    className="flex items-center gap-1.5 border-2 border-outline bg-violet-dark px-2 py-1 font-display text-sm font-bold text-parchment shadow-[2px_2px_0_var(--color-outline)] hover:brightness-110 disabled:opacity-60"
                  >
                    <PixelIcon name={f.icon} size={16} /> {f.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </ParchmentCard>

        {/* direita: ações, sugestões e histórico */}
        <aside className="order-3 flex min-w-0 flex-col gap-4 xl:order-none" aria-label="Ações e histórico">
          <PixelPanel variant="violet" title="Ações Rápidas" icon="star">
            <ul className="flex flex-col gap-1">
              {QUICK_ACTIONS.map((a) => (
                <li key={a.label}>
                  <button
                    type="button"
                    onClick={() => prefill(a.prompt(focus))}
                    className="flex w-full items-center gap-2 border-2 border-surface-3 bg-surface px-2 py-1.5 text-left text-sm font-semibold hover:border-gold hover:bg-surface-2"
                  >
                    <PixelIcon name={a.icon} size={20} /> {a.label}
                  </button>
                </li>
              ))}
            </ul>
          </PixelPanel>
          <PixelPanel variant="violet" title="Sugestões de Perguntas" icon="scroll">
            {suggestionTopics.length ? (
              <ul className="flex flex-col gap-1.5">
                {suggestionTopics.map(({ s, t }) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectId(s.id);
                        prefill(
                          `Explique "${t.label}" (${s.name}) e como isso costuma ser cobrado na minha banca.`,
                        );
                      }}
                      className="w-full border-2 border-parchment-3 bg-paper-soft px-2 py-1 text-left text-sm text-ink italic hover:border-gold-dark"
                    >
                      “Explique {t.label}.”
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">As sugestões vêm dos tópicos do seu edital aprovado.</p>
            )}
          </PixelPanel>
          <PixelPanel variant="violet" title="Histórico da Conversa" icon="books">
            {list.isLoading ? (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-9" />
                <Skeleton className="h-9" />
              </div>
            ) : list.isError ? (
              <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
            ) : !list.data?.length ? (
              <p className="text-sm text-muted">Nenhuma conversa ainda.</p>
            ) : (
              <ul className="flex max-h-[260px] flex-col gap-1 overflow-y-auto">
                {list.data.map((c) => (
                  <li key={c.id} className="flex items-stretch">
                    <Link
                      to={`?c=${encodeURIComponent(c.id)}`}
                      aria-current={c.id === activeId ? 'page' : undefined}
                      className={cn(
                        'flex min-w-0 flex-1 items-center gap-2 border-2 px-2 py-1 text-sm',
                        c.id === activeId
                          ? 'border-gold bg-surface-2 text-gold'
                          : 'border-transparent hover:border-surface-3 hover:bg-surface-2',
                      )}
                    >
                      <PixelIcon name="scroll" size={16} />
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      <span className="text-[0.7rem] text-muted">{timeLabel(c.updatedAt).split(' ')[1]}</span>
                    </Link>
                    <button
                      type="button"
                      className="px-1.5 opacity-60 hover:opacity-100 focus-visible:opacity-100"
                      aria-label={`Apagar a conversa “${c.title}”`}
                      onClick={() => setToDelete(c)}
                    >
                      <PixelIcon name="close" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PixelPanel>
        </aside>
      </div>

      {/* barra de mensagem (pena + campo + enviar), como no protótipo */}
      <form
        onSubmit={submit}
        className="frame frame-sm frame-gold-night mt-4 flex items-end gap-2"
        aria-label="Enviar pergunta ao Oráculo"
      >
        <span
          className="hidden h-12 w-12 shrink-0 items-center justify-center border-2 border-outline bg-violet-dark sm:flex"
          aria-hidden="true"
        >
          <PixelIcon name="quill" size={28} />
        </span>
        <label htmlFor="oracle-input" className="sr-only">
          Sua pergunta ao Oráculo
        </label>
        <textarea
          id="oracle-input"
          ref={inputRef}
          rows={2}
          className="pixel-input min-h-[52px] flex-1 resize-y"
          value={draft}
          maxLength={ORACLE_MESSAGE_MAX}
          placeholder="Digite sua pergunta, dúvida ou solicitação de estudo… (Enter envia)"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          disabled={send.isPending}
        />
        <PixelButton
          type="submit"
          variant="primary"
          size="lg"
          icon="arrowright"
          loading={send.isPending}
          disabled={draft.trim().length < 2}
          aria-label="Enviar"
        >
          Enviar
        </PixelButton>
      </form>
      <p className="mt-1 text-xs text-muted">
        {draft.length}/{ORACLE_MESSAGE_MAX} · Respostas geradas por IA podem conter erros: confira leis e o
        edital oficial. O Oráculo não revela respostas de avaliações.
      </p>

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
