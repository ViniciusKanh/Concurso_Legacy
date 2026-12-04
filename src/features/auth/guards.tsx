import type { ReactNode } from 'react';
import { Navigate, useLocation, useSearchParams } from 'react-router';
import { useSession } from '@/lib/session';
import { LoadingState, ErrorState } from '@/components/ui/Feedback';

function FullScreen({ children }: { children: ReactNode }) {
  return <div className="flex min-h-[100dvh] items-center justify-center bg-night">{children}</div>;
}

/** Páginas privadas: exige sessão válida (verificada no servidor). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession();
  const location = useLocation();
  if (session.isLoading)
    return (
      <FullScreen>
        <LoadingState label="Abrindo os portões do reino…" />
      </FullScreen>
    );
  if (session.isError)
    return (
      <FullScreen>
        <ErrorState message="Não foi possível verificar sua sessão." onRetry={() => session.refetch()} />
      </FullScreen>
    );
  if (!session.data?.user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  // Controle de idade (18+): conta antiga sem data ou menor de idade → página própria.
  if (session.data.user.age !== 'adult' && location.pathname !== '/idade')
    return <Navigate to="/idade" replace />;
  return <>{children}</>;
}

/** Login/cadastro: quem já está autenticado segue para a Central. */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const session = useSession();
  const [params] = useSearchParams();
  if (session.isLoading)
    return (
      <FullScreen>
        <LoadingState />
      </FullScreen>
    );
  const user = session.data?.user;
  // Fonte única do destino pós-autenticação: diagnóstico pendente → onboarding; senão → ?next= seguro.
  if (user)
    return <Navigate to={user.onboardingCompleted ? safeNext(params.get('next')) : '/onboarding'} replace />;
  return <>{children}</>;
}

/** Aceita apenas caminhos internos em ?next= (evita open redirect). */
export function safeNext(raw: string | null): string {
  if (!raw) return '/app';
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded.startsWith('/') && !decoded.startsWith('//') && !decoded.startsWith('/\\')) return decoded;
  } catch {
    // ignora
  }
  return '/app';
}

/** Área administrativa: o servidor também exige papel admin em cada rota /api/admin. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session.data?.user?.role !== 'admin') return <Navigate to="/app" replace />;
  return <>{children}</>;
}
