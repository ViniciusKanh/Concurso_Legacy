import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useMutation } from '@tanstack/react-query';
import { forgotPasswordSchema, resetPasswordSchema } from '@shared/schemas/auth';
import { api, ApiRequestError, fieldErrors } from '@/lib/api';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { FormField, Input, PasswordInput } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { AuthLayout, FormAlert } from './AuthLayout';
import { PasswordChecklist } from './PasswordChecklist';

function RequestForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const m = useMutation({
    mutationFn: (e: string) => api('/api/auth/password/forgot', { body: { email: e } }),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = forgotPasswordSchema.safeParse({ email });
    if (!p.success) return setError(p.error.issues[0]?.message);
    setError(undefined);
    m.mutate(p.data.email);
  };
  if (m.isSuccess) {
    return (
      <>
        <FormAlert tone="success">
          Se houver uma conta com este e-mail, enviaremos um link de redefinição válido por 1 hora.
        </FormAlert>
        <FormAlert tone="info">
          Aviso da versão 0.1: o envio de e-mails ainda depende da configuração de um provedor. Em
          desenvolvimento local, o link aparece no terminal do servidor.
        </FormAlert>
        <Link to="/login" className="font-semibold text-blue-dark underline">
          Voltar para o login
        </Link>
      </>
    );
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {m.error ? (
        <FormAlert>{m.error instanceof ApiRequestError ? m.error.message : 'Falha ao solicitar.'}</FormAlert>
      ) : null}
      <FormField label="E-mail da conta" error={error} required>
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={describedBy}
            invalid={invalid}
          />
        )}
      </FormField>
      <PixelButton type="submit" variant="secondary" full icon="scroll" loading={m.isPending}>
        Enviar link de recuperação
      </PixelButton>
      <Link to="/login" className="text-center text-sm font-semibold text-blue-dark underline">
        Voltar para o login
      </Link>
    </form>
  );
}

function ResetForm({ token }: { token: string }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [passwordConfirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => api('/api/auth/password/reset', { body: { token, password, passwordConfirm } }),
    onSuccess: () => navigate('/login?redefinida=1', { replace: true }),
    onError: (e) => setErrors(fieldErrors(e)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = resetPasswordSchema.safeParse({ token, password, passwordConfirm });
    if (!p.success) {
      const f: Record<string, string> = {};
      p.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      return setErrors(f);
    }
    m.mutate();
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {m.error ? (
        <FormAlert>
          {m.error instanceof ApiRequestError ? m.error.message : 'Falha ao redefinir.'}{' '}
          <Link to="/recuperar" className="underline">
            Solicitar novo link
          </Link>
        </FormAlert>
      ) : null}
      {errors.token ? <FormAlert>Link inválido. Solicite um novo.</FormAlert> : null}
      <FormField label="Nova senha" error={errors.password} required>
        {({ id, describedBy, invalid }) => (
          <>
            <PasswordInput
              id={id}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
            <PasswordChecklist password={password} />
          </>
        )}
      </FormField>
      <FormField label="Confirmar nova senha" error={errors.passwordConfirm} required>
        {({ id, describedBy, invalid }) => (
          <PasswordInput
            id={id}
            autoComplete="new-password"
            value={passwordConfirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-describedby={describedBy}
            invalid={invalid}
          />
        )}
      </FormField>
      <PixelButton type="submit" variant="primary" full icon="shield" loading={m.isPending}>
        Redefinir senha
      </PixelButton>
    </form>
  );
}

export function RecoverPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  useDocumentTitle(token ? 'Redefinir senha' : 'Recuperar acesso');
  return (
    <AuthLayout
      title={token ? 'Nova senha' : 'Recuperar acesso'}
      subtitle={
        token ? 'Escolha uma nova senha. Outras sessões serão encerradas.' : 'Informe o e-mail da sua conta.'
      }
    >
      {token ? <ResetForm token={token} /> : <RequestForm />}
    </AuthLayout>
  );
}
