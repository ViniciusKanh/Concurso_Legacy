import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { loginSchema } from '@shared/schemas/auth';
import type { SessionUser } from '@shared/api';
import { api, ApiRequestError, fieldErrors } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { Checkbox, FormField, Input, PasswordInput } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { AuthLayout, FormAlert } from './AuthLayout';

export function LoginPage() {
  useDocumentTitle('Entrar');
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const reset = params.get('redefinida') === '1';

  const mutation = useMutation({
    mutationFn: (body: { email: string; password: string; remember: boolean }) =>
      api<{ user: SessionUser }>('/api/auth/login', { body }),
    // O guarda RedirectIfAuthenticated decide o destino ao receber a sessão.
    onSuccess: (data) => qc.setQueryData(keys.session, data),
    onError: (err) => setErrors(fieldErrors(err)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ email, password, remember });
    if (!parsed.success) {
      const f: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      setErrors(f);
      return;
    }
    setErrors({});
    mutation.mutate({ email: parsed.data.email, password, remember });
  };

  const serverError =
    mutation.error instanceof ApiRequestError
      ? mutation.error.status === 503
        ? 'O servidor do reino está em manutenção (configuração pendente). Tente novamente em alguns minutos.'
        : mutation.error.message
      : mutation.error
        ? 'Não foi possível entrar. Verifique sua conexão.'
        : null;

  return (
    <AuthLayout
      title="Entrar no Reino"
      subtitle="Continue sua jornada rumo à aprovação."
      footer={
        <p>
          Ainda não tem conta?{' '}
          <Link to="/cadastro" className="font-bold text-gold underline underline-offset-4">
            Criar conta
          </Link>
        </p>
      }
    >
      {reset ? <FormAlert tone="success">Senha redefinida. Entre com a nova senha.</FormAlert> : null}
      {serverError ? <FormAlert>{serverError}</FormAlert> : null}
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <FormField label="E-mail" error={errors.email} required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => (setEmail(e.target.value), setErrors(({ email: _e, ...r }) => r))}
              aria-describedby={describedBy}
              invalid={invalid}
              required
            />
          )}
        </FormField>
        <FormField label="Senha" error={errors.password} required>
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="current-password"
              value={password}
              onChange={(e) => (setPassword(e.target.value), setErrors(({ password: _p, ...r }) => r))}
              aria-describedby={describedBy}
              invalid={invalid}
              required
            />
          )}
        </FormField>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Checkbox
            label="Manter conectado neste dispositivo"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          <Link to="/recuperar" className="text-sm font-semibold text-blue-dark underline underline-offset-4">
            Esqueci minha senha
          </Link>
        </div>
        <PixelButton
          type="submit"
          variant="primary"
          size="lg"
          full
          icon="swords"
          loading={mutation.isPending}
        >
          Entrar
        </PixelButton>
        <p className="text-center text-xs text-ink-soft">
          {remember
            ? 'Você continua conectado até clicar em “Sair”. Desmarque em computadores compartilhados.'
            : 'A sessão termina ao fechar o navegador.'}
        </p>
      </form>
    </AuthLayout>
  );
}
