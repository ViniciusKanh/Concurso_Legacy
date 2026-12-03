import { Link } from 'react-router';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { Logo } from '@/components/brand/Logo';

const DRAFT_NOTE =
  'MINUTA — documento provisório, ainda NÃO revisado juridicamente. Não constitui declaração de conformidade legal (LGPD).';

const CONTENT = {
  termos: {
    title: 'Termos de Uso',
    sections: [
      [
        'Objeto',
        'O Concurso Legacy é uma plataforma de apoio à preparação para concursos públicos. Não é vinculado a bancas, órgãos ou comissões organizadoras e não garante aprovação.',
      ],
      [
        'Conta',
        'Você é responsável pela confidencialidade da sua senha. Uma conta é pessoal e intransferível.',
      ],
      [
        'Conteúdo gerado por IA',
        'Conteúdos produzidos com apoio de inteligência artificial podem conter erros. O edital oficial e suas retificações prevalecem sempre.',
      ],
      [
        'Gamificação',
        'XP, níveis, moedas e cristais são virtuais, sem valor monetário, e não podem ser comprados ou trocados.',
      ],
      ['Encerramento', 'Você pode excluir sua conta a qualquer momento em Configurações › Privacidade.'],
    ],
  },
  privacidade: {
    title: 'Política de Privacidade',
    sections: [
      [
        'Dados coletados',
        'Nome, e-mail, senha (armazenada apenas como hash scrypt), perfil de estudo, disponibilidade, concursos cadastrados, preferências de interface e registros de atividade sem conteúdo sensível.',
      ],
      [
        'Finalidade',
        'Personalizar sua preparação, manter sua sessão segura e calcular seu progresso a partir de atividades reais.',
      ],
      [
        'Compartilhamento',
        'Não vendemos dados. Funcionalidades futuras de IA (Gemini API) processarão documentos e conteúdos no servidor; esta política será atualizada antes da ativação.',
      ],
      ['Seus direitos', 'Você pode exportar e excluir seus dados em Configurações › Privacidade.'],
      ['Retenção', 'Política de retenção pendente de aprovação (decisão D008).'],
    ],
  },
} as const;

export function LegalPage({ kind }: { kind: keyof typeof CONTENT }) {
  const c = CONTENT[kind];
  useDocumentTitle(c.title);
  return (
    <div className="min-h-[100dvh] bg-night px-3 py-8">
      <div className="mx-auto max-w-[760px]">
        <Link to="/" className="mb-4 inline-flex items-center gap-2 font-display text-gold">
          <Logo variant="brasao" decorative className="w-10" /> Concurso Legacy
        </Link>
        <article className="frame frame-parchment">
          <h1 className="text-3xl font-bold">{c.title}</h1>
          <p role="note" className="my-3 border-2 border-ruby-dark bg-[#fbe1de] p-2 text-sm font-semibold">
            {DRAFT_NOTE}
          </p>
          {c.sections.map(([h, t]) => (
            <section key={h} className="mt-4">
              <h2 className="text-xl font-bold">{h}</h2>
              <p className="text-ink-soft">{t}</p>
            </section>
          ))}
        </article>
      </div>
    </div>
  );
}
