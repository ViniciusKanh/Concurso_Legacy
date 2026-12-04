import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { usePublicInfo } from '@/lib/platform';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { Logo } from '@/components/brand/Logo';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { PixelButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/** Moldura das páginas públicas (Status, FAQ, Termos, Privacidade). */
export function PublicShell({
  title,
  icon,
  children,
}: {
  title: string;
  icon: IconName;
  children: ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] bg-night px-3 py-8">
      <div className="mx-auto max-w-[860px]">
        <nav className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 font-display text-gold">
          <Link to="/" className="inline-flex items-center gap-2">
            <Logo variant="brasao" decorative className="w-10" /> Concurso Legacy
          </Link>
          <span className="ml-auto flex gap-3 text-sm">
            <Link to="/faq" className="underline-offset-4 hover:underline">
              FAQ
            </Link>
            <Link to="/status" className="underline-offset-4 hover:underline">
              Status
            </Link>
            <Link to="/privacidade" className="underline-offset-4 hover:underline">
              Privacidade
            </Link>
            <Link to="/termos" className="underline-offset-4 hover:underline">
              Termos
            </Link>
          </span>
        </nav>
        <article className="frame frame-parchment">
          <h1 className="flex items-center gap-2 text-3xl font-bold">
            <PixelIcon name={icon} size={36} /> {title}
          </h1>
          {children}
        </article>
      </div>
    </div>
  );
}

type Health = { status: string; database: string; version: string };

export function StatusPage() {
  useDocumentTitle('Status do reino');
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => api<Health>('/api/health'),
    retry: 0,
    refetchInterval: 60_000,
  });
  const info = usePublicInfo();
  const i = info.data;
  const rows: Array<{ label: string; ok: boolean | null; detail: string }> = [
    {
      label: 'Servidor',
      ok: health.isLoading ? null : health.isSuccess,
      detail: health.isSuccess
        ? `Respondendo (versão ${health.data.version})`
        : health.isLoading
          ? 'Verificando…'
          : 'Sem resposta',
    },
    {
      label: 'Banco de dados',
      ok: health.isLoading ? null : health.data?.database === 'ok',
      detail:
        health.data?.database === 'ok' ? 'Conectado' : health.isLoading ? 'Verificando…' : 'Indisponível',
    },
    {
      label: 'Funcionamento geral',
      ok: i ? !i.maintenance : null,
      detail: i?.maintenance ? i.maintenanceMessage || 'Em manutenção programada' : 'Operando normalmente',
    },
    {
      label: 'Inteligência artificial',
      ok: i ? i.aiEnabled : null,
      detail: i?.aiEnabled
        ? 'Ativa (cada estudante usa a própria chave Gemini)'
        : 'Temporariamente desativada pelo administrador',
    },
    {
      label: 'E-mails (confirmação e senha)',
      ok: i ? i.emailEnabled : null,
      detail: i?.emailEnabled ? 'Envio configurado' : 'Envio indisponível no momento',
    },
  ];
  return (
    <PublicShell title="Status do reino" icon="castle">
      <p className="mt-2 text-ink-soft">Situação dos serviços agora. A página se atualiza a cada minuto.</p>
      {i?.announcement ? (
        <p role="note" className="mt-3 border-2 border-blue-dark bg-[#e1ecf8] p-2 text-sm font-semibold">
          {i.announcement}
        </p>
      ) : null}
      <ul className="mt-4 flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3 border-2 border-parchment-3 bg-paper-soft p-3">
            <span
              aria-hidden="true"
              className={cn(
                'h-4 w-4 shrink-0 border-2 border-outline',
                r.ok === null ? 'bg-parchment-3' : r.ok ? 'bg-emerald' : 'bg-ruby',
              )}
            />
            <span className="min-w-0 flex-1">
              <span className="block font-display font-bold">{r.label}</span>
              <span className="block text-sm text-ink-soft">{r.detail}</span>
            </span>
            <span className="sr-only">
              {r.ok === null ? 'verificando' : r.ok ? 'normal' : 'com problema'}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <PixelButton
          icon="cycle"
          onClick={() => void Promise.all([health.refetch(), info.refetch()])}
          loading={health.isFetching}
        >
          Verificar agora
        </PixelButton>
        <Link to="/faq" className="self-center font-semibold underline">
          Dúvidas e suporte
        </Link>
      </div>
    </PublicShell>
  );
}

const FAQ: Array<[string, ReactNode]> = [
  [
    'O que é o Concurso Legacy?',
    'Uma plataforma gratuita de preparação para concursos públicos em estilo RPG: você envia o edital, a IA monta o curso (disciplinas, módulos e aulas), cria avaliações, revisões e um plano de estudos — e você evolui seu herói com estudo real.',
  ],
  [
    'É gratuito? Por que preciso de uma chave da Gemini?',
    <>
      Sim, a plataforma é gratuita. As aulas, questões e o Oráculo usam a Gemini (Google), e cada estudante
      usa a <strong>própria chave gratuita</strong>. Crie a sua em{' '}
      <a
        className="underline"
        href="https://aistudio.google.com/apikey"
        target="_blank"
        rel="noopener noreferrer"
      >
        aistudio.google.com/apikey
      </a>{' '}
      e cadastre em Configurações › Minhas chaves de IA.
    </>,
  ],
  [
    'Minha chave fica segura?',
    'Ela é testada, cifrada (AES-256-GCM) e guardada no servidor; nunca é exibida de volta nem enviada ao navegador. Só os 4 últimos caracteres aparecem para você identificá-la. Você pode removê-la a qualquer momento.',
  ],
  [
    'O Google usa o que eu envio para a IA?',
    'Na cota gratuita da Gemini, o Google pode usar entradas e respostas para melhorar os produtos, inclusive com revisão humana. Por isso, não escreva dados pessoais nas perguntas ao Oráculo. Se quiser mais privacidade, ative o faturamento no Google AI Studio: no plano pago o Google não usa os dados para melhorar produtos.',
  ],
  [
    'Por que é só para maiores de 18 anos?',
    'Os termos da Gemini API não permitem oferecer o serviço a menores de 18 anos. Por isso pedimos a data de nascimento no cadastro.',
  ],
  [
    'Há limite de uso?',
    'Sim: há um limite diário de usos da IA por estudante (e um limite geral da plataforma) para manter o serviço estável. Ele renova à meia-noite (horário de Brasília). Aulas, questões e revisões já criadas continuam disponíveis.',
  ],
  [
    'Não recebi o e-mail de confirmação.',
    'Confira a caixa de spam/promoções. Em Configurações › Conta você pode reenviar o link (válido por 48 horas).',
  ],
  ['Esqueci a senha.', <>Use “Esqueci minha senha” no login. O link chega por e-mail e vale por 1 hora.</>],
  [
    'De onde vêm as questões oficiais?',
    'Das provas anteriores que VOCÊ envia em Inteligência de Bancas › Provas Anteriores, marcando “Importar questões”. A correção usa o gabarito oficial que você informa (nunca uma resposta inventada pela IA). Essas questões ficam apenas no seu banco pessoal de estudo.',
  ],
  [
    'Encontrei um erro numa aula ou questão.',
    'Use o botão “Reportar erro”. Nas questões, o Revisor (IA) confere na hora; se o erro for confirmado, a questão é retirada das próximas avaliações. Todos os relatos chegam ao administrador.',
  ],
  [
    'Para que servem moedas e cristais?',
    'Por enquanto, são apenas um registro do seu esforço: não têm valor monetário, não podem ser comprados nem trocados. Uma loja de itens cosméticos está planejada; nada de estudo será bloqueado por eles.',
  ],
  [
    'Como excluo meus dados?',
    'Em Configurações › Privacidade você exporta tudo (JSON) e exclui a conta de forma definitiva. PDFs de editais são apagados automaticamente após o prazo informado na Política de Privacidade.',
  ],
];

export function FaqPage() {
  useDocumentTitle('Perguntas frequentes e suporte');
  const info = usePublicInfo();
  const contact = info.data?.controller.contactEmail;
  return (
    <PublicShell title="Perguntas frequentes" icon="scroll">
      <div className="mt-4 flex flex-col gap-2">
        {FAQ.map(([q, a]) => (
          <details key={q} className="border-2 border-parchment-3 bg-paper-soft p-3 open:bg-paper-soft">
            <summary className="cursor-pointer font-display font-bold">{q}</summary>
            <div className="mt-2 text-ink-soft">{a}</div>
          </details>
        ))}
      </div>
      <section className="mt-6 border-t-2 border-parchment-3 pt-4" aria-labelledby="suporte">
        <h2 id="suporte" className="flex items-center gap-2 text-2xl font-bold">
          <PixelIcon name="bell" size={28} /> Suporte
        </h2>
        <p className="mt-1 text-ink-soft">
          {contact ? (
            <>
              Escreva para{' '}
              <a className="font-semibold underline" href={`mailto:${contact}`}>
                {contact}
              </a>
              . Respondemos por ordem de chegada. Para erros de conteúdo, prefira o botão “Reportar erro” na
              própria aula ou questão.
            </>
          ) : (
            'O canal de contato ainda não foi configurado. Para erros de conteúdo, use o botão “Reportar erro” na própria aula ou questão.'
          )}
        </p>
        <p className="mt-2 text-sm">
          Situação dos serviços:{' '}
          <Link to="/status" className="underline">
            página de status
          </Link>
          .
        </p>
      </section>
    </PublicShell>
  );
}
