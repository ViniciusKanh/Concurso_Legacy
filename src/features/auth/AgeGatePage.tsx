import { useState, type FormEvent } from 'react';
import { resetAppearanceOnLogout } from '@/lib/appearance';
import { Navigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiRequestError, fieldErrors } from '@/lib/api';
import { keys, useLogout, useSession } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { FormField, Input, PasswordInput } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { AuthLayout, FormAlert } from './AuthLayout';

/**
 * Controle de idade: contas criadas antes desta regra informam a data de nascimento (uma única vez).
 * Menores de 18 anos não usam a plataforma (termos da Gemini API) e podem excluir a conta aqui mesmo.
 */
export function AgeGatePage() {
  useDocumentTitle('Data de nascimento');
  const session = useSession();
  const qc = useQueryClient();
  const logout = useLogout();
  const [birthDate, setBirthDate] = useState('');
  const [pw, setPw] = useState('');
  const save = useMutation({
    mutationFn: () => api('/api/auth/birth-date', { method: 'PUT', body: { birthDate } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.session }),
  });
  const del = useMutation({
    mutationFn: () =>
      api('/api/account', { method: 'DELETE', body: { password: pw, confirmation: 'EXCLUIR' } }),
    onSuccess: () => {
      qc.clear();
      resetAppearanceOnLogout();
      qc.setQueryData(keys.session, { user: null });
    },
  });
  const user = session.data?.user;
  if (!user) return <Navigate to="/login" replace />;
  if (user.age === 'adult')
    return <Navigate to={user.onboardingCompleted ? '/app' : '/onboarding'} replace />;

  if (user.age === 'minor')
    return (
      <AuthLayout title="Acesso restrito" subtitle="Plataforma para maiores de 18 anos">
        <p className="text-ink">
          O Concurso Legacy usa a inteligência artificial Gemini, cujos termos não permitem o uso por menores
          de 18 anos. Por isso, sua conta não pode acessar a plataforma. Você pode excluí-la agora — todos os
          seus dados serão apagados.
        </p>
        {del.error ? (
          <FormAlert>
            {del.error instanceof ApiRequestError ? del.error.message : 'Falha ao excluir.'}
          </FormAlert>
        ) : null}
        <form
          className="mt-3 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            del.mutate();
          }}
        >
          <FormField label="Confirme sua senha" error={fieldErrors(del.error).password} required>
            {({ id, describedBy, invalid }) => (
              <PasswordInput
                id={id}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
                autoComplete="current-password"
              />
            )}
          </FormField>
          <PixelButton type="submit" variant="danger" icon="close" loading={del.isPending} full>
            Excluir minha conta
          </PixelButton>
          <PixelButton type="button" variant="ghost" onClick={() => logout.mutate()} full>
            Sair
          </PixelButton>
        </form>
      </AuthLayout>
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <AuthLayout title="Só mais um passo" subtitle="Informe sua data de nascimento">
      <p className="mb-3 text-ink">
        Atualizamos nossas regras: o Concurso Legacy é destinado a maiores de 18 anos. Informe sua data de
        nascimento para continuar — ela só pode ser informada uma vez.
      </p>
      {save.error && !fieldErrors(save.error).birthDate ? (
        <FormAlert>
          {save.error instanceof ApiRequestError ? save.error.message : 'Não foi possível salvar.'}
        </FormAlert>
      ) : null}
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <FormField label="Data de nascimento" error={fieldErrors(save.error).birthDate} required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              type="date"
              autoComplete="bday"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <PixelButton
          type="submit"
          size="lg"
          icon="shield"
          loading={save.isPending}
          disabled={!birthDate}
          full
        >
          Continuar
        </PixelButton>
      </form>
    </AuthLayout>
  );
}
