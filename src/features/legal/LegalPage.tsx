import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { PublicInfoDto } from '@shared/api';
import { usePublicInfo } from '@/lib/platform';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PublicShell } from '@/features/system/PublicPages';

/** Data de vigência dos textos (atualize ao alterar o conteúdo e avise os usuários). */
export const LEGAL_EFFECTIVE_DATE = '04/12/2026';
const GOOGLE_PRIVACY = 'https://policies.google.com/privacy';
const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
    {children}
  </a>
);

type Section = [string, ReactNode];

function controllerBlock(i: PublicInfoDto | undefined): ReactNode {
  const c = i?.controller;
  if (!c?.name)
    return 'Os dados do controlador ainda não foram publicados pelo administrador. Enquanto isso, use o contato indicado na página de Suporte.';
  return (
    <>
      <strong>{c.name}</strong>
      {c.document ? `, ${c.document}` : ''}
      {c.city ? `, ${c.city}` : ''} — pessoa responsável pelo Concurso Legacy e pelas decisões sobre o
      tratamento dos seus dados (controlador, art. 5º, VI, da LGPD).{' '}
      {c.contactEmail ? (
        <>
          Canal do titular e de privacidade (art. 41 da LGPD):{' '}
          <a className="font-semibold underline" href={`mailto:${c.contactEmail}`}>
            {c.contactEmail}
          </a>
          .
        </>
      ) : null}
    </>
  );
}

function privacy(i: PublicInfoDto | undefined): Section[] {
  const days = i?.retentionEditalPdfDays ?? 90;
  return [
    ['1. Quem é o controlador', controllerBlock(i)],
    [
      '2. Quais dados tratamos',
      <ul className="list-disc pl-5" key="d">
        <li>
          <strong>Cadastro:</strong> nome de exibição, e-mail, senha (somente o hash scrypt — nunca a senha em
          si) e data de nascimento (para confirmar a idade mínima de 18 anos).
        </li>
        <li>
          <strong>Perfil (opcional):</strong> nome completo, cidade/UF, ocupação, formação, biografia, foto e
          avatar.
        </li>
        <li>
          <strong>Estudo:</strong> concursos e cargos, editais e provas em PDF que você envia, conteúdo
          programático, disponibilidade semanal, planos de estudo aprovados, aulas geradas, respostas, notas,
          flashcards, conversas com o Oráculo, relatos de erro e eventos de progresso (XP, missões,
          conquistas).
        </li>
        <li>
          <strong>Chaves de API que você cadastra</strong> (Gemini e, opcionalmente, YouTube): cifradas com
          AES-256-GCM; nunca voltam ao navegador.
        </li>
        <li>
          <strong>Dados técnicos:</strong> cookie de sessão, endereço IP transformado em hash para limitar
          tentativas, registros de auditoria (ação e data, sem conteúdo), registros de uso da IA (operação,
          modelo, tokens e tempo — sem o texto) e erros técnicos sem dados pessoais (e-mails e números são
          removidos antes de gravar).
        </li>
      </ul>,
    ],
    [
      '3. Para que usamos e com qual base legal (art. 7º da LGPD)',
      <ul className="list-disc pl-5" key="f">
        <li>
          <strong>Execução do contrato (inciso V):</strong> criar e manter sua conta, gerar cursos, aulas,
          avaliações, planos e revisões, calcular seu progresso e enviar e-mails de confirmação e de
          redefinição de senha.
        </li>
        <li>
          <strong>Legítimo interesse (inciso IX):</strong> segurança, prevenção de fraude e abuso (limites de
          uso, CAPTCHA), monitoramento de erros e melhoria da estabilidade — sempre com o mínimo de dados.
        </li>
        <li>
          <strong>Cumprimento de obrigação legal (inciso II):</strong> atender pedidos de autoridades nos
          limites da lei.
        </li>
      </ul>,
    ],
    [
      '4. Inteligência artificial e decisões automatizadas',
      <>
        <p>
          As aulas, questões, a leitura de editais/provas, o Revisor e o Oráculo usam a Gemini API (Google)
          com a <strong>sua própria chave</strong>. O que é enviado à IA (trechos do edital, do seu perfil de
          estudo, suas perguntas) passa a ser tratado também pelo Google, segundo os termos da sua conta
          Google e a <A href={GOOGLE_PRIVACY}>Política de Privacidade do Google</A>. Na cota gratuita, o
          Google pode usar essas entradas e respostas para melhorar seus produtos, inclusive com revisão
          humana — <strong>não escreva dados pessoais ou sensíveis nas perguntas</strong>.
        </p>
        <p className="mt-2">
          Algumas decisões são automáticas: a proposta do plano de estudos (que só vale depois que você
          aprova) e a suspensão de uma questão quando o Revisor confirma um erro. Você pode pedir revisão
          humana de qualquer decisão automatizada (art. 20 da LGPD) pelo canal do titular ou pelo botão
          “Reportar erro”.
        </p>
      </>,
    ],
    [
      '5. Com quem compartilhamos (operadores) e transferência internacional',
      <>
        <p>
          Não vendemos nem alugamos dados. Usamos fornecedores que tratam dados em nosso nome ou a seu pedido:
        </p>
        <ul className="list-disc pl-5">
          <li>Vercel Inc. — hospedagem da aplicação e das funções do servidor;</li>
          <li>Turso — banco de dados (libSQL) em nuvem;</li>
          <li>
            Google — Gemini API (com a sua chave), YouTube Data API e player do YouTube, e Gmail para os
            e-mails;
          </li>
          <li>Cloudflare — verificação anti-robô (Turnstile), quando ativada;</li>
          <li>Wikimedia (Wikipédia) — consulta de termos para leitura complementar, sem dados pessoais.</li>
        </ul>
        <p className="mt-2">
          Esses serviços podem processar dados fora do Brasil (principalmente nos Estados Unidos). A
          transferência ocorre para executar o serviço que você contratou e com fornecedores que oferecem
          garantias contratuais de proteção de dados (art. 33 da LGPD). Ao assistir a um vídeo incorporado, o
          YouTube (Google) pode coletar dados conforme a{' '}
          <A href={GOOGLE_PRIVACY}>Política de Privacidade do Google</A> e os{' '}
          <A href="https://www.youtube.com/t/terms">Termos do YouTube</A>; usamos o modo de privacidade
          aprimorada (youtube-nocookie).
        </p>
      </>,
    ],
    [
      '6. Por quanto tempo guardamos',
      <ul className="list-disc pl-5" key="r">
        <li>
          Dados da conta e de estudo: enquanto a conta existir; apagados de forma definitiva quando você
          exclui a conta.
        </li>
        <li>
          PDF do edital: apagado automaticamente {days} dias após a última atualização (os dados aprovados
          continuam).
        </li>
        <li>PDF de prova anterior: apagado logo após a análise.</li>
        <li>
          Envios não concluídos: apagados em 2 dias. Sessões e links de e-mail: apagados após expirarem.
        </li>
        <li>Registros de uso da IA: até 400 dias. Erros técnicos resolvidos: 90 dias.</li>
        <li>
          Cópias de segurança do provedor do banco podem conter dados por um período limitado até serem
          substituídas automaticamente.
        </li>
      </ul>,
    ],
    [
      '7. Segurança',
      'Senhas com hash scrypt, chaves de API cifradas (AES-256-GCM), conexão HTTPS, cookies de sessão httpOnly, proteção contra CSRF, XSS, SSRF e acesso indevido entre contas, limites de tentativas e registros de auditoria. Nenhum sistema é 100% seguro: se houver incidente com risco relevante, comunicaremos você e a ANPD (art. 48 da LGPD).',
    ],
    [
      '8. Seus direitos (art. 18 da LGPD)',
      <>
        <p>
          Você pode, a qualquer momento: confirmar o tratamento e acessar seus dados; corrigir dados
          (Configurações); obter a portabilidade e uma cópia completa (Configurações › Privacidade › Exportar,
          em JSON); excluir a conta e os dados (Configurações › Privacidade); saber com quem compartilhamos; e
          pedir revisão de decisões automatizadas.
        </p>
        <p className="mt-2">
          Pedidos que não puderem ser feitos pela própria plataforma podem ser enviados ao canal do titular
          (item 1). Você também pode reclamar à Autoridade Nacional de Proteção de Dados (
          <A href="https://www.gov.br/anpd">gov.br/anpd</A>).
        </p>
      </>,
    ],
    [
      '9. Cookies',
      'Usamos apenas um cookie essencial de sessão (httpOnly), necessário para manter você conectado. Não usamos cookies de publicidade nem ferramentas de rastreamento de terceiros. O Turnstile (quando ativo) e o player do YouTube podem usar cookies técnicos próprios.',
    ],
    [
      '10. Idade mínima',
      'A plataforma é destinada exclusivamente a maiores de 18 anos, porque os termos da Gemini API não permitem o serviço para menores. Contas de menores são bloqueadas e podem ser excluídas pelo próprio titular.',
    ],
    [
      '11. Alterações desta política',
      'Podemos atualizar esta política para refletir mudanças no serviço ou na lei. A data de vigência fica no topo; mudanças relevantes serão avisadas na plataforma.',
    ],
  ];
}

function terms(i: PublicInfoDto | undefined): Section[] {
  return [
    [
      '1. Objeto',
      'O Concurso Legacy é uma plataforma gratuita de apoio à preparação para concursos públicos, com conteúdos gerados com apoio de inteligência artificial e elementos de jogo. Não é vinculado a bancas, órgãos públicos ou comissões organizadoras e não garante aprovação.',
    ],
    [
      '2. Quem pode usar',
      'Pessoas maiores de 18 anos, com dados verdadeiros no cadastro. A conta é pessoal e intransferível.',
    ],
    [
      '3. Sua conta e sua chave de IA',
      <>
        Você é responsável pela confidencialidade da senha e pelas atividades da conta. Para usar a IA, você
        cadastra a sua própria chave da Gemini API e aceita os{' '}
        <A href="https://ai.google.dev/gemini-api/terms">termos da Gemini API</A> diretamente com o Google —
        inclusive eventuais custos, se você ativar faturamento. A plataforma usa a chave apenas para as
        funções que você aciona.
      </>,
    ],
    [
      '4. Uso aceitável',
      'Não é permitido: tentar acessar dados de outras pessoas; contornar limites, CAPTCHA ou medidas de segurança; usar robôs para gerar conteúdo em massa; enviar arquivos maliciosos ou conteúdo ilícito; ou usar a plataforma para violar direitos de terceiros. Podemos suspender contas que descumpram estas regras.',
    ],
    [
      '5. Arquivos que você envia',
      'Ao enviar editais e provas, você declara poder usá-los para estudo pessoal. Questões oficiais importadas de provas ficam apenas no seu banco pessoal, para seu estudo, e não podem ser redistribuídas pela plataforma. Os direitos sobre provas, editais e vídeos pertencem aos respectivos titulares.',
    ],
    [
      '6. Conteúdo gerado por IA',
      'Aulas, questões, explicações e recomendações geradas por IA podem conter erros ou ficar desatualizadas. O edital oficial, suas retificações e a legislação vigente prevalecem sempre. Use “Reportar erro” quando encontrar um problema.',
    ],
    [
      '7. Gamificação',
      'XP, níveis, moedas, cristais e conquistas são virtuais, sem valor monetário, e não podem ser comprados, vendidos ou trocados. Nenhum conteúdo de estudo é bloqueado por eles.',
    ],
    [
      '8. Disponibilidade e limites',
      'O serviço é oferecido gratuitamente, “no estado em que se encontra”, e pode passar por manutenções, mudanças de funcionalidades e limites diários de uso para manter a estabilidade. Faremos o possível para avisar com antecedência.',
    ],
    [
      '9. Responsabilidade',
      'Na medida permitida pela lei, não respondemos por resultados em concursos, por decisões tomadas apenas com base em conteúdo gerado por IA, nem por indisponibilidades de serviços de terceiros (Google, provedores de hospedagem e banco de dados).',
    ],
    [
      '10. Encerramento',
      'Você pode excluir sua conta a qualquer momento em Configurações › Privacidade. Podemos encerrar contas que violem estes termos, preservando seu direito de exportar os dados quando possível.',
    ],
    [
      '11. Privacidade',
      <>
        O tratamento de dados pessoais segue a{' '}
        <Link to="/privacidade" className="font-semibold underline">
          Política de Privacidade
        </Link>
        .
      </>,
    ],
    [
      '12. Lei aplicável e contato',
      <>
        Estes termos seguem a legislação brasileira, inclusive o Código de Defesa do Consumidor e a LGPD; fica
        eleito o foro do domicílio do usuário.{' '}
        {i?.controller.contactEmail ? (
          <>
            Contato:{' '}
            <a className="underline" href={`mailto:${i.controller.contactEmail}`}>
              {i.controller.contactEmail}
            </a>
            .
          </>
        ) : null}
      </>,
    ],
  ];
}

export function LegalPage({ kind }: { kind: 'termos' | 'privacidade' }) {
  const title = kind === 'termos' ? 'Termos de Uso' : 'Política de Privacidade';
  useDocumentTitle(title);
  const info = usePublicInfo();
  const sections = kind === 'termos' ? terms(info.data) : privacy(info.data);
  return (
    <PublicShell title={title} icon={kind === 'termos' ? 'scales' : 'shield'}>
      <p className="mt-2 text-sm text-ink-soft">Vigente desde {LEGAL_EFFECTIVE_DATE}.</p>
      {sections.map(([h, t]) => (
        <section key={h} className="mt-5">
          <h2 className="text-xl font-bold">{h}</h2>
          <div className="mt-1 text-ink-soft">{t}</div>
        </section>
      ))}
    </PublicShell>
  );
}
