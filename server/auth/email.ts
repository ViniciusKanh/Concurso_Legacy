import { getEnv } from '../env.js';

/**
 * Envio de e-mails transacionais.
 * BLOQUEADO: nenhum provedor de e-mail foi aprovado/configurado (D008).
 * Em desenvolvimento local, com AUTH_DEV_EMAIL_LOG=true, o link é exibido no terminal do servidor
 * para permitir testar os fluxos. Nunca habilitado em preview/produção.
 */
export interface OutgoingEmail {
  to: string;
  subject: string;
  link: string;
}

export interface EmailResult {
  delivered: boolean;
}

export async function sendEmail(msg: OutgoingEmail): Promise<EmailResult> {
  const env = getEnv();
  if (!env.isProductionLike && env.AUTH_DEV_EMAIL_LOG === 'true') {
    console.info(
      `\n[email:dev] Para: ${msg.to}\n[email:dev] Assunto: ${msg.subject}\n[email:dev] Link: ${msg.link}\n`,
    );
    return { delivered: true };
  }
  console.warn('[email] Provedor de e-mail não configurado: mensagem não enviada.');
  return { delivered: false };
}
