import { useLocation } from 'react-router';
import { FUTURE_ITEMS } from '@/components/layout/navigation';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { PixelPanel } from '@/components/ui/Panel';
import { PixelLinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { NotFoundPage } from './NotFoundPage';

/** Página honesta para módulos do roadmap ainda não implementados (sem simular funcionalidade). */
export function FuturePage() {
  const { pathname } = useLocation();
  const item = FUTURE_ITEMS.find((i) => i.to === pathname);
  useDocumentTitle(item?.label ?? 'Em construção');
  if (!item) return <NotFoundPage inApp />;
  return (
    <>
      <PageHeader
        icon={item.icon}
        title={item.label}
        subtitle="Território ainda não desbravado."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: item.label }]}
      />
      <PixelPanel variant="stone">
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <OracleSprite scale={5} />
          <StatusBadge tone="future" className="text-sm">
            Previsto para a versão {item.release}
          </StatusBadge>
          <p className="max-w-xl text-lg">{item.description}</p>
          <p className="max-w-xl text-muted">
            Este módulo ainda não está disponível. Ele será liberado com funcionalidades reais, seguindo o
            roadmap do Concurso Legacy.
          </p>
          <PixelLinkButton to="/app" icon="castle">
            Voltar à Central da Jornada
          </PixelLinkButton>
        </div>
      </PixelPanel>
    </>
  );
}
