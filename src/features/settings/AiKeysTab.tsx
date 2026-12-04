import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AiReadinessDto, UserKeyDto } from '@shared/api';
import { api, errorMessage, fieldErrors } from '@/lib/api';
import { useAiReadiness } from '@/lib/platform';
import { keys } from '@/lib/session';
import { ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { FormField, PasswordInput } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';

type KeyName = UserKeyDto['id'];
const META: Record<
  KeyName,
  { title: string; required: boolean; help: React.ReactNode; placeholder: string }
> = {
  gemini: {
    title: 'Chave da Gemini (obrigatória para a IA)',
    required: true,
    placeholder: 'AIza…',
    help: (
      <ol className="list-decimal pl-5">
        <li>
          Entre em{' '}
          <a
            className="font-semibold underline"
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
          >
            aistudio.google.com/apikey
          </a>{' '}
          com sua conta Google.
        </li>
        <li>Clique em “Create API key” (Criar chave de API). A cota gratuita basta para estudar.</li>
        <li>Copie a chave e cole abaixo. Nós testamos antes de salvar.</li>
      </ol>
    ),
  },
  youtube: {
    title: 'Chave do YouTube (opcional)',
    required: false,
    placeholder: 'AIza…',
    help: (
      <p>
        Sem ela, as videoaulas usam a cota diária compartilhada da plataforma. Para ter a sua: no{' '}
        <a
          className="font-semibold underline"
          href="https://console.cloud.google.com/apis/library/youtube.googleapis.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google Cloud Console
        </a>
        , ative a “YouTube Data API v3” e crie uma chave em Credenciais.
      </p>
    ),
  },
};

function KeyCard({ k }: { k: UserKeyDto }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState('');
  const [confirm, setConfirm] = useState(false);
  const m = META[k.id];
  const done = (r: AiReadinessDto & { test?: { ok: boolean; message: string } }) => {
    qc.setQueryData(['me', 'ai'], r);
    void qc.invalidateQueries({ queryKey: ['oracle'] });
    if (r.test) toast.push(r.test.ok ? 'success' : 'error', r.test.message);
  };
  const save = useMutation({
    mutationFn: () =>
      api<AiReadinessDto & { test: { ok: boolean; message: string } }>(`/api/me/keys/${k.id}`, {
        method: 'PUT',
        body: { value },
      }),
    onSuccess: (r) => {
      setValue('');
      done(r);
    },
  });
  const test = useMutation({
    mutationFn: () =>
      api<AiReadinessDto & { test: { ok: boolean; message: string } }>(`/api/me/keys/${k.id}/test`, {
        method: 'POST',
      }),
    onSuccess: done,
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: () => api<AiReadinessDto>(`/api/me/keys/${k.id}`, { method: 'DELETE' }),
    onSuccess: (r) => {
      setConfirm(false);
      done(r);
      toast.push('info', 'Chave removida.');
    },
  });
  return (
    <section className="border-2 border-parchment-3 bg-paper-soft p-3">
      <h3 className="flex flex-wrap items-center gap-2 font-display text-lg font-bold">
        <PixelIcon name={k.id === 'gemini' ? 'wizard' : 'play'} size={24} /> {m.title}
        {k.configured ? (
          <StatusBadge tone={k.lastTestOk === false ? 'warning' : 'success'}>
            {k.lastTestOk === false ? 'Falhou no último teste' : `Cadastrada ••••${k.last4}`}
          </StatusBadge>
        ) : (
          <StatusBadge tone={m.required ? 'warning' : 'info'}>Não cadastrada</StatusBadge>
        )}
      </h3>
      <div className="mt-1 text-sm text-ink-soft">{m.help}</div>
      <form
        className="mt-2 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormField
          label={k.configured ? 'Trocar chave' : 'Colar chave'}
          error={
            fieldErrors(save.error).value ??
            (save.error && !fieldErrors(save.error).value ? errorMessage(save.error) : undefined)
          }
          className="min-w-[240px] flex-1"
        >
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={m.placeholder}
              autoComplete="off"
              spellCheck={false}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <PixelButton type="submit" icon="check" loading={save.isPending} disabled={value.trim().length < 10}>
          Testar e salvar
        </PixelButton>
        {k.configured ? (
          <>
            <PixelButton
              type="button"
              variant="secondary"
              icon="cycle"
              loading={test.isPending}
              onClick={() => test.mutate()}
            >
              Testar
            </PixelButton>
            <PixelButton type="button" variant="ghost" icon="close" onClick={() => setConfirm(true)}>
              Remover
            </PixelButton>
          </>
        ) : null}
      </form>
      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => del.mutate()}
        loading={del.isPending}
        title="Remover chave?"
        confirmLabel="Remover"
        description={
          <p>
            {m.required
              ? 'Sem a chave da Gemini, as funções de IA ficam indisponíveis até você cadastrar outra.'
              : 'As buscas de videoaulas voltam a usar a cota da plataforma.'}
          </p>
        }
      />
    </section>
  );
}

/** Configurações › Minhas chaves de IA: cada estudante usa a própria chave Gemini (cifrada no servidor). */
export function AiKeysTab({ emailVerified }: { emailVerified: boolean }) {
  const q = useAiReadiness();
  const qc = useQueryClient();
  const toast = useToast();
  const resend = useMutation({
    mutationFn: () => api<{ delivered: boolean }>('/api/auth/email/resend', { method: 'POST' }),
    onSuccess: (r) =>
      toast.push(
        r.delivered ? 'success' : 'info',
        r.delivered
          ? 'Link enviado. Confira seu e-mail (e o spam).'
          : 'Envio de e-mail indisponível no momento.',
      ),
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <div className="flex flex-col gap-3">
      <p>
        O Concurso Legacy é gratuito: as aulas, questões e o Oráculo usam a <strong>sua</strong> chave da
        Gemini. Ela é testada, cifrada e usada só no servidor — nunca volta ao navegador.
      </p>
      <p className="border-2 border-gold-dark bg-[#fff4d6] p-2 text-sm">
        <strong>Privacidade:</strong> na cota gratuita, o Google pode usar o que é enviado à IA para melhorar
        os produtos dele. Não escreva dados pessoais nas perguntas. Com faturamento ativado no AI Studio, esse
        uso deixa de ocorrer.
      </p>
      {d.emailVerificationPending && !emailVerified ? (
        <div className="flex flex-wrap items-center gap-2 border-2 border-ruby-dark bg-[#fbe1de] p-2 text-sm font-semibold">
          <PixelIcon name="warning" size={20} /> Confirme seu e-mail para liberar a IA.
          <PixelButton
            size="sm"
            variant="secondary"
            loading={resend.isPending}
            onClick={() => resend.mutate()}
          >
            Reenviar link
          </PixelButton>
          <PixelButton
            size="sm"
            variant="ghost"
            onClick={() => void qc.invalidateQueries({ queryKey: keys.session })}
          >
            Já confirmei
          </PixelButton>
        </div>
      ) : null}
      {d.usingPlatformKey ? (
        <p className="text-sm text-ink-soft">
          Como administrador, você usa a chave da plataforma enquanto não cadastrar a sua.
        </p>
      ) : null}
      {!d.aiEnabled ? (
        <p className="text-sm font-semibold text-ruby-dark">
          A IA está temporariamente desativada pelo administrador.
        </p>
      ) : null}
      <p className="text-sm">
        Uso da IA hoje: <strong>{d.usedToday}</strong>
        {d.userDailyLimit ? ` de ${d.userDailyLimit}` : ''} (renova à meia-noite, horário de Brasília).
      </p>
      {d.keys.map((k) => (
        <KeyCard key={k.id} k={k} />
      ))}
    </div>
  );
}
