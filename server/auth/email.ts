import nodemailer from 'nodemailer';
import type { Db } from '../db/client.js';
import { getEnv } from '../env.js';
import { getSecretValue } from '../services/secrets-store.js';
import { getPlatformSettings } from '../services/platform.js';

/**
 * E-mails transacionais via Gmail (SMTP smtp.gmail.com:465 com "senha de app").
 * Configuração no Painel Admin › E-mail: endereço Gmail (system_settings) + senha de app (cifrada em app_secrets).
 * Sem configuração: em desenvolvimento local com AUTH_DEV_EMAIL_LOG=true o link aparece no terminal;
 * em preview/produção nada é enviado (e a interface informa que o envio está indisponível).
 */
export type EmailKind = 'verify' | 'reset' | 'test' | 'alert' | 'support';
export interface OutgoingEmail {
  to: string;
  subject: string;
  kind: EmailKind;
  /** Link de ação (verificação/redefinição). */
  link?: string;
  /** Texto livre (teste/alerta). */
  text?: string;
}
export interface EmailResult {
  delivered: boolean;
  error?: string;
}

type Sender = (m: { from: string; to: string; subject: string; text: string; html: string }) => Promise<void>;
let testSender: Sender | null = null;
/** Somente testes: captura os e-mails em vez de enviar. */
export function setEmailSenderForTests(s: Sender | null) {
  testSender = s;
}

export async function getEmailConfig(
  db: Db,
): Promise<{ user: string; fromName: string; pass: string | null }> {
  const s = await getPlatformSettings(db);
  return {
    user: s['email.gmailUser'],
    fromName: s['email.fromName'] || 'Concurso Legacy',
    pass: await getSecretValue(db, 'GMAIL_APP_PASSWORD'),
  };
}

export async function isEmailConfigured(db: Db): Promise<boolean> {
  const c = await getEmailConfig(db);
  return !!(c.user && c.pass);
}

const COPY: Record<EmailKind, { title: string; intro: string; button: string; outro: string }> = {
  verify: {
    title: 'Confirme seu e-mail',
    intro:
      'Bem-vindo(a) ao Concurso Legacy! Confirme seu e-mail para liberar as aulas, questões e o Oráculo.',
    button: 'Confirmar e-mail',
    outro: 'O link vale por 48 horas. Se você não criou esta conta, ignore esta mensagem.',
  },
  reset: {
    title: 'Redefinir sua senha',
    intro: 'Recebemos um pedido para redefinir a senha da sua conta.',
    button: 'Criar nova senha',
    outro:
      'O link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore — sua senha continua a mesma.',
  },
  test: {
    title: 'Teste de envio',
    intro: '',
    button: '',
    outro: 'E-mail de teste enviado pelo Painel Admin.',
  },
  alert: {
    title: 'Alerta do servidor',
    intro: '',
    button: '',
    outro: 'Veja os detalhes em Painel Admin › Monitoramento.',
  },
  support: {
    title: 'Central de Atendimento',
    intro: '',
    button: 'Abrir o chamado',
    outro: 'Responda pelo próprio Concurso Legacy (não responda este e-mail).',
  },
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Modelo HTML simples (tabelas + estilos inline, compatível com Gmail/Outlook) na paleta do reino. */
export function renderEmail(m: OutgoingEmail): { text: string; html: string } {
  const c = COPY[m.kind];
  const body = m.text ?? c.intro;
  const text = [
    c.title,
    '',
    body,
    m.link ? `\n${c.button}: ${m.link}` : '',
    '',
    c.outro,
    '',
    '— Concurso Legacy',
  ].join('\n');
  const button = m.link
    ? `<p style="margin:24px 0"><a href="${esc(m.link)}" style="background:#E9B95E;color:#171A2C;border:3px solid #171A2C;padding:12px 20px;font-weight:bold;text-decoration:none;display:inline-block">${esc(c.button)}</a></p>
<p style="font-size:12px;color:#5b5f73">Se o botão não abrir, copie este endereço:<br><span style="word-break:break-all">${esc(m.link)}</span></p>`
    : '';
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#171A2C;padding:24px;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;border:4px solid #E9B95E;background:#F3E7C9">
<tr><td style="background:#252B42;padding:16px 20px;color:#E9B95E;font-size:20px;font-weight:bold">&#9733; Concurso Legacy</td></tr>
<tr><td style="padding:20px;color:#171A2C;font-size:15px;line-height:1.5">
<h1 style="font-size:20px;margin:0 0 12px">${esc(c.title)}</h1>
<p style="margin:0;white-space:pre-line">${esc(body)}</p>${button}
<p style="font-size:13px;color:#5b5f73;margin-top:20px">${esc(c.outro)}</p>
</td></tr>
<tr><td style="background:#252B42;padding:10px 20px;color:#F3E7C9;font-size:12px">Cada estudo constrói seu legado.</td></tr>
</table></body></html>`;
  return { text, html };
}

export async function sendEmail(db: Db, msg: OutgoingEmail): Promise<EmailResult> {
  const env = getEnv();
  const cfg = await getEmailConfig(db);
  const { text, html } = renderEmail(msg);
  const from = `"${cfg.fromName.replace(/"/g, '')}" <${cfg.user}>`;
  if (testSender) {
    await testSender({ from, to: msg.to, subject: msg.subject, text, html });
    return { delivered: true };
  }
  if (cfg.user && cfg.pass) {
    try {
      const transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: cfg.user, pass: cfg.pass },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
      await transport.sendMail({ from, to: msg.to, subject: msg.subject, text, html });
      return { delivered: true };
    } catch (err) {
      // Sem o endereço de destino nem o conteúdo no log.
      const code =
        (err as { code?: string; responseCode?: number }).responseCode ?? (err as { code?: string }).code;
      console.warn(`[email] falha no envio (${msg.kind}): ${String(code ?? 'erro')}`);
      return {
        delivered: false,
        error:
          code === 535 || code === 'EAUTH'
            ? 'O Gmail recusou o login. Use uma "senha de app" (Conta Google › Segurança › Verificação em duas etapas › Senhas de app).'
            : 'Não foi possível enviar pelo Gmail agora.',
      };
    }
  }
  if (!env.isProductionLike && env.AUTH_DEV_EMAIL_LOG === 'true') {
    console.info(
      `\n[email:dev] Para: ${msg.to}\n[email:dev] Assunto: ${msg.subject}\n[email:dev] ${msg.link ?? msg.text ?? ''}\n`,
    );
    return { delivered: true };
  }
  console.warn('[email] Gmail não configurado no Painel Admin: mensagem não enviada.');
  return { delivered: false, error: 'Envio de e-mail não configurado.' };
}
