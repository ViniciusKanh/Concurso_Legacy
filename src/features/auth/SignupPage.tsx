import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { signupSchema } from '@shared/schemas/auth';
import type { SessionUser } from '@shared/api';
import { api, ApiRequestError, fieldErrors } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { Checkbox, FormField, Input, PasswordInput } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Feedback';
import { AuthLayout, FormAlert } from './AuthLayout';
import { PasswordChecklist } from './PasswordChecklist';
import { usePublicInfo } from '@/lib/platform';
import { Turnstile } from '@/components/ui/Turnstile';

export function SignupPage() {
  useDocumentTitle('Criar conta');
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    passwordConfirm: '',
    birthDate: '',
    captchaToken: '',
    acceptTerms: false,
  });
  const info = usePublicInfo();
  const siteKey = info.data?.turnstileSiteKey ?? null;
  // Data máxima: quem completa 18 anos hoje.
  const maxBirth = (() => {
    const d = new Date();
    return `${d.getFullYear() - 18}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    // O erro do campo some assim que o usuário o corrige.
    setErrors(({ [k]: _removed, ...rest }) => rest);
  };

  const mutation = useMutation({
    mutationFn: (body: typeof form) => api<{ user: SessionUser }>('/api/auth/signup', { body }),
    onSuccess: (data) => {
      toast.push('success', 'Conta criada! Vamos preparar seu herói.');
      qc.setQueryData(keys.session, data); // o guarda leva ao onboarding
    },
    onError: (err) => setErrors(fieldErrors(err)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (siteKey && !form.captchaToken) {
      setErrors({ captcha: 'Conclua a verificação anti-robô.' });
      return;
    }
    const parsed = signupSchema.safeParse(form);
    if (!parsed.success) {
      const f: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      setErrors(f);
      return;
    }
    setErrors({});
    mutation.mutate(form);
  };

  const serverError =
    mutation.error instanceof ApiRequestError
      ? mutation.error.message
      : mutation.error
        ? 'Não foi possível criar a conta.'
        : null;

  return (
    <AuthLayout
      title="Criar conta"
      subtitle="Cada estudo constrói seu legado."
      footer={
        <p>
          Já tem conta?{' '}
          <Link to="/login" className="font-bold text-gold underline underline-offset-4">
            Entrar
          </Link>
        </p>
      }
    >
      {serverError ? (
        <FormAlert>
          {serverError}
          {mutation.error instanceof ApiRequestError && mutation.error.code === 'email_taken' ? (
            <>
              {' '}
              <Link to="/login" className="underline">
                Entrar
              </Link>{' '}
              ·{' '}
              <Link to="/recuperar" className="underline">
                Recuperar senha
              </Link>
            </>
          ) : null}
        </FormAlert>
      ) : null}
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <FormField
          label="Nome do herói"
          hint="Como você quer ser chamado na jornada."
          error={errors.name}
          required
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              autoComplete="name"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
              maxLength={60}
            />
          )}
        </FormField>
        <FormField label="E-mail" error={errors.email} required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField label="Senha" error={errors.password} required>
          {({ id, describedBy, invalid }) => (
            <>
              <PasswordInput
                id={id}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => set('password', e.target.value)}
                aria-describedby={[describedBy, `${id}-req`].filter(Boolean).join(' ')}
                invalid={invalid}
              />
              <PasswordChecklist password={form.password} id={`${id}-req`} />
            </>
          )}
        </FormField>
        <FormField label="Confirmar senha" error={errors.passwordConfirm} required>
          {({ id, describedBy, invalid }) => (
            <PasswordInput
              id={id}
              autoComplete="new-password"
              value={form.passwordConfirm}
              onChange={(e) => set('passwordConfirm', e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField
          label="Data de nascimento"
          hint="O Concurso Legacy é destinado a maiores de 18 anos."
          error={errors.birthDate}
          required
        >
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="date"
              autoComplete="bday"
              min="1900-01-01"
              max={maxBirth}
              value={form.birthDate}
              onChange={(e) => set('birthDate', e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        {siteKey ? (
          <div>
            <Turnstile siteKey={siteKey} onToken={(t) => set('captchaToken', t)} />
            {errors.captcha ? <p className="text-sm font-semibold text-ruby">{errors.captcha}</p> : null}
          </div>
        ) : null}
        <Checkbox
          checked={form.acceptTerms}
          onChange={(e) => set('acceptTerms', e.target.checked)}
          error={errors.acceptTerms}
          label={
            <>
              Li e aceito os{' '}
              <Link to="/termos" target="_blank" className="font-semibold text-blue-dark underline">
                Termos de Uso
              </Link>{' '}
              e a{' '}
              <Link to="/privacidade" target="_blank" className="font-semibold text-blue-dark underline">
                Política de Privacidade
              </Link>
              . Declaro ter 18 anos ou mais.
            </>
          }
        />
        <PixelButton
          type="submit"
          variant="primary"
          size="lg"
          full
          icon="shield"
          loading={mutation.isPending}
        >
          Criar conta
        </PixelButton>
      </form>
    </AuthLayout>
  );
}
