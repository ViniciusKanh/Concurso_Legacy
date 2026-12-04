import { useEffect } from 'react';
import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { reportClientError } from '@/lib/telemetry';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelButton } from '@/components/ui/Button';

/** Erro inesperado de renderização/rota: registra no monitoramento e oferece recarregar. */
export function RouteErrorPage() {
  const err = useRouteError();
  const message = isRouteErrorResponse(err)
    ? `${err.status} ${err.statusText}`
    : err instanceof Error
      ? `${err.name}: ${err.message}`
      : 'Erro desconhecido';
  useEffect(() => {
    // Falha ao baixar um pedaço do app após um deploy novo: recarregar resolve.
    reportClientError(message, 'route_error');
  }, [message]);
  const chunk = /dynamically imported module|Failed to fetch|Importing a module script failed/i.test(message);
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-night p-6 text-center text-parchment">
      <OracleSprite scale={5} />
      <h1 className="font-display text-3xl font-bold text-gold">Um feitiço deu errado</h1>
      <p className="max-w-[520px]">
        {chunk
          ? 'Uma nova versão do reino acabou de ser publicada. Recarregue a página para continuar.'
          : 'Algo inesperado aconteceu nesta tela. O erro foi registrado para o administrador. Seu progresso está salvo.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <PixelButton icon="cycle" onClick={() => location.reload()}>
          Recarregar
        </PixelButton>
        <Link to="/app" className="self-center underline">
          Voltar à Central
        </Link>
      </div>
    </div>
  );
}
