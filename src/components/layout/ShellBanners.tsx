import { Link } from 'react-router';
import { useSession } from '@/lib/session';
import { useAiReadiness, usePublicInfo } from '@/lib/platform';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';

/**
 * Avisos do topo: manutenção, comunicado do administrador e o que falta para usar a IA
 * (chave Gemini própria e e-mail confirmado). Para não-admins em manutenção, mostra a tela de manutenção.
 */
export function ShellBanners() {
  const session = useSession();
  const info = usePublicInfo();
  const user = session.data?.user;
  const ai = useAiReadiness(!!user);
  const i = info.data;
  const d = ai.data;
  return (
    <div className="mb-3 flex flex-col gap-2 empty:hidden">
      {i?.maintenance && user?.role === 'admin' ? (
        <p
          role="status"
          className="frame frame-sm frame-violet flex items-center gap-2 text-sm text-parchment"
        >
          <PixelIcon name="warning" size={20} /> Modo manutenção ATIVO — só administradores acessam. Desative
          em Painel Admin › Plataforma.
        </p>
      ) : null}
      {i?.announcement ? (
        <p
          role="note"
          className="frame frame-sm frame-gold-night flex items-center gap-2 text-sm text-parchment"
        >
          <PixelIcon name="bell" size={20} /> {i.announcement}
        </p>
      ) : null}
      {d && (!d.hasGeminiKey || d.emailVerificationPending) ? (
        <div className="frame frame-sm frame-violet flex flex-wrap items-center gap-3 text-parchment">
          <OracleSprite scale={2} />
          <p className="min-w-[220px] flex-1 text-sm">
            <strong className="font-display text-gold">Prepare seu grimório: </strong>
            {d.emailVerificationPending ? 'confirme seu e-mail (enviamos um link) ' : ''}
            {d.emailVerificationPending && !d.hasGeminiKey ? 'e ' : ''}
            {!d.hasGeminiKey ? 'cadastre sua chave gratuita da Gemini ' : ''}
            para liberar aulas, questões e o Oráculo.
          </p>
          <Link
            to="/app/configuracoes?aba=ia"
            className="border-2 border-outline bg-gold px-3 py-1.5 font-display text-sm font-bold text-ink hover:brightness-110"
          >
            Configurar agora
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/** Tela inteira de manutenção para quem não é administrador. */
export function MaintenanceScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-night p-6 text-center text-parchment">
      <OracleSprite scale={5} />
      <h1 className="font-display text-3xl font-bold text-gold">O reino está em manutenção</h1>
      <p className="max-w-[520px]">
        {message || 'Estamos melhorando o castelo. Volte em alguns minutos — seu progresso está salvo.'}
      </p>
      <Link to="/status" className="underline">
        Ver status dos serviços
      </Link>
    </div>
  );
}
