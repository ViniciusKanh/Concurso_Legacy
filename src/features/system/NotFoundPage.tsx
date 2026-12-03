import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelLinkButton } from '@/components/ui/Button';
import { PixelIcon } from '@/components/pixel/PixelIcon';

export function NotFoundPage({ inApp = false }: { inApp?: boolean }) {
  useDocumentTitle('Página não encontrada');
  return (
    <div className={inApp ? 'py-10' : 'flex min-h-[100dvh] items-center justify-center bg-night px-3'}>
      <div className="frame frame-gold mx-auto flex max-w-md flex-col items-center gap-3 text-center">
        <PixelIcon name="map" size={64} />
        <h1 className="text-3xl font-bold text-gold">Caminho perdido</h1>
        <p>Este território não existe no mapa do reino.</p>
        <PixelLinkButton to={inApp ? '/app' : '/'} icon="castle">
          {inApp ? 'Voltar à Central' : 'Voltar ao início'}
        </PixelLinkButton>
      </div>
    </div>
  );
}
