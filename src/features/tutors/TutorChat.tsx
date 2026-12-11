/**
 * Conversa com um Mestre (D024). Usa o mesmo endpoint do Oráculo com `tutorId`: mesmas regras,
 * mesma trava durante avaliações, mesmos limites de consumo. A saudação vem da persona salva (sem IA).
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OracleConversationDto, OracleMessageDto, OracleSendResultDto, TutorDto } from '@shared/api';
import { ORACLE_MESSAGE_MAX } from '@shared/schemas/oracle';
import { api, errorMessage } from '@/lib/api';
import { tutorKeys } from '@/lib/tutors';
import { Modal } from '@/components/ui/Overlay';
import { PixelButton } from '@/components/ui/Button';
import { LoadingState, useToast } from '@/components/ui/Feedback';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { SafeMarkdown } from '@/features/oracle/SafeMarkdown';
import { cn } from '@/lib/cn';

const QUICK = [
  'Por onde começo a estudar a sua matéria neste edital?',
  'Explique o tópico que mais cai, do básico ao avançado.',
  'Crie 3 questões de treino (inéditas) com gabarito comentado.',
];

export function TutorChat({
  tutor,
  subjectName,
  onClose,
}: {
  tutor: TutorDto | null;
  subjectName: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLOListElement>(null);
  const tutorId = tutor?.id ?? '';

  const convs = useQuery({
    queryKey: tutorKeys.conversations(tutorId),
    queryFn: () => api<OracleConversationDto[]>(`/api/tutors/${tutorId}/conversations`),
    enabled: !!tutor,
  });
  // Ao abrir, continua a conversa mais recente com este Mestre (a página remonta o chat por Mestre).
  const current = conversationId ?? convs.data?.[0]?.id ?? null;

  const conv = useQuery({
    queryKey: ['oracle', 'conversation', current ?? 'nova'],
    queryFn: () =>
      api<{ conversation: OracleConversationDto; messages: OracleMessageDto[] }>(
        `/api/oracle/conversations/${current}`,
      ),
    enabled: !!current,
  });

  const send = useMutation({
    mutationFn: (content: string) =>
      api<OracleSendResultDto>('/api/oracle/messages', {
        body: { content, tutorId, ...(current ? { conversationId: current } : {}) },
      }),
    onSuccess: (r) => {
      setDraft('');
      setConversationId(r.conversationId);
      void qc.invalidateQueries({ queryKey: tutorKeys.conversations(tutorId) });
      void qc.invalidateQueries({ queryKey: ['oracle', 'conversation', r.conversationId] });
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const messages = current ? (conv.data?.messages ?? []) : [];
  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: 'end' });
  }, [messages.length, send.isPending]);

  if (!tutor) return null;
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const t = draft.trim();
    if (t.length >= 2 && !send.isPending) send.mutate(t);
  };

  return (
    <Modal
      open={!!tutor}
      onClose={onClose}
      title={`${tutor.name} — ${subjectName}`}
      side="right"
      className="w-[min(96vw,520px)]!"
    >
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center gap-3 border-b-2 border-outline/60 pb-2">
          <span className="flex h-20 w-16 shrink-0 items-end justify-center border-2 border-outline bg-surface">
            <HeroSprite avatar={tutor.avatar} scale={2} />
          </span>
          <div className="min-w-0">
            <p className="font-display font-bold text-gold">{tutor.epithet}</p>
            <p className="text-xs text-muted">{tutor.persona.temperament}</p>
            <PixelButton
              size="sm"
              variant="ghost"
              icon="plus"
              className="mt-1"
              onClick={() => setConversationId('')}
              disabled={!current}
            >
              Nova conversa
            </PixelButton>
          </div>
        </div>

        <ol ref={listRef} className="flex flex-1 flex-col gap-2 overflow-y-auto pr-1" aria-live="polite">
          <li className="max-w-[92%] border-2 border-violet-dark bg-paper-soft px-3 py-2 text-ink">
            <p className="sr-only">{tutor.name} diz:</p>
            <p>{tutor.persona.greeting}</p>
            <p className="mt-1 text-[0.7rem] text-ink-soft">Saudação do Mestre (já salva, sem IA)</p>
          </li>
          {current && conv.isLoading ? <LoadingState label="Abrindo a conversa…" /> : null}
          {messages.map((m) => (
            <li
              key={m.id}
              className={cn(
                'max-w-[92%] border-2 px-3 py-2 break-words',
                m.role === 'user'
                  ? 'self-end border-blue-dark bg-[#dbe8f7] text-ink'
                  : 'border-violet-dark bg-paper-soft text-ink',
              )}
            >
              <p className="sr-only">{m.role === 'user' ? 'Você disse:' : `${tutor.name} respondeu:`}</p>
              {m.role === 'user' ? (
                <p className="whitespace-pre-wrap">{m.content}</p>
              ) : (
                <SafeMarkdown text={m.content} />
              )}
              {m.truncated ? (
                <p className="mt-1 text-xs font-semibold text-ruby-dark">
                  Resposta interrompida pelo limite de tamanho. Peça “continue”.
                </p>
              ) : null}
            </li>
          ))}
          {send.isPending ? (
            <li className="flex items-center gap-2 text-sm text-muted">
              <PixelIcon name="hourglass" size={18} className="anim-float" /> {tutor.name} está pensando…
            </li>
          ) : null}
        </ol>

        {!messages.length ? (
          <div className="flex flex-wrap gap-1">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send.mutate(q)}
                disabled={send.isPending}
                className="min-h-[40px] border-2 border-outline bg-surface px-2 text-left text-xs font-semibold text-parchment hover:text-gold disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor="tutor-msg" className="sr-only">
            Mensagem para {tutor.name}
          </label>
          <textarea
            id="tutor-msg"
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, ORACLE_MESSAGE_MAX))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={3}
            placeholder={`Pergunte a ${tutor.name} sobre ${subjectName}…`}
            className="pixel-input min-h-[88px] resize-y"
          />
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>
              {draft.length}/{ORACLE_MESSAGE_MAX} · usa sua chave Gemini
            </span>
            <PixelButton
              type="submit"
              variant="ai"
              icon="chat"
              loading={send.isPending}
              disabled={draft.trim().length < 2}
            >
              Enviar
            </PixelButton>
          </div>
        </form>
      </div>
    </Modal>
  );
}
