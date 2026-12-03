import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiRequestError } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { LoadingState } from '@/components/ui/Feedback';
import { AuthLayout, FormAlert } from './AuthLayout';

export function VerifyPage() {
  useDocumentTitle('Verificar e-mail');
  const [params] = useSearchParams();
  const token = params.get('token');
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => api('/api/auth/email/verify', { body: { token } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.session }),
  });
  const started = useRef(false);
  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      m.mutate();
    }
  }, [token, m]);

  return (
    <AuthLayout title="Verificação de e-mail">
      {!token ? <FormAlert>Link de verificação incompleto.</FormAlert> : null}
      {m.isPending ? <LoadingState label="Conferindo o selo real…" /> : null}
      {m.isSuccess ? <FormAlert tone="success">E-mail confirmado com sucesso!</FormAlert> : null}
      {m.isError ? (
        <FormAlert>
          {m.error instanceof ApiRequestError ? m.error.message : 'Falha na verificação.'}
        </FormAlert>
      ) : null}
      <Link to="/app" className="font-semibold text-blue-dark underline">
        Ir para a Central da Jornada
      </Link>
    </AuthLayout>
  );
}
