import type { IconName } from '@/components/pixel/PixelIcon';

export interface NavItem {
  label: string;
  to: string;
  icon: IconName;
  /** Versão do roadmap em que o módulo será entregue; ausente = disponível. */
  release?: string;
  description?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Mapa de navegação (04_MAPA_DE_TELAS.md). Módulos futuros levam a uma página explicativa honesta. */
export const NAV: NavGroup[] = [
  {
    label: 'Jornada',
    items: [
      { label: 'Central da Jornada', to: '/app', icon: 'castle' },
      {
        label: 'Meu Dia',
        to: '/app/hoje',
        icon: 'sun',
        release: 'v0.4',
        description: 'Agenda diária com sessões de estudo e revisões do seu plano aprovado.',
      },
      {
        label: 'Mapa da Jornada',
        to: '/app/jornada',
        icon: 'map',
        release: 'v0.9',
        description:
          'Mapa com os marcos reais da sua preparação: edital, plano, estudo, revisões, simulados e prova.',
      },
      {
        label: 'Missões',
        to: '/app/missoes',
        icon: 'flag',
        release: 'v0.9',
        description: 'Missões flexíveis vinculadas a atividades reais, com recompensas idempotentes.',
      },
    ],
  },
  {
    label: 'Inteligência',
    items: [
      { label: 'Atlas dos Concursos', to: '/app/concursos', icon: 'atlas' },
      {
        label: 'Arquivo Real — Editais',
        to: '/app/editais',
        icon: 'scroll',
        release: 'v0.2',
        description:
          'Upload do edital em PDF ou link oficial, leitura com Gemini e conferência humana com referência de páginas.',
      },
      {
        label: 'Inteligência de Bancas',
        to: '/app/bancas',
        icon: 'temple',
        release: 'v0.3',
        description:
          'Pesquisa de provas e gabaritos oficiais, classificação de questões e mapa de incidência com fontes e amostras auditáveis.',
      },
    ],
  },
  {
    label: 'Preparação',
    items: [
      {
        label: 'Planejador de Estudos',
        to: '/app/planejador',
        icon: 'calendar',
        release: 'v0.4',
        description: 'Plano personalizado dentro da sua disponibilidade, com prévia e aprovação.',
      },
      {
        label: 'Academia Legacy',
        to: '/app/academia',
        icon: 'cap',
        release: 'v0.5',
        description:
          'Cursos, disciplinas, módulos, planos de aula e aulas completas geradas a partir do edital.',
      },
      {
        label: 'Biblioteca',
        to: '/app/biblioteca',
        icon: 'books',
        release: 'v0.5',
        description: 'Materiais, referências e videoaulas verificadas.',
      },
      {
        label: 'Oráculo IA',
        to: '/app/oraculo',
        icon: 'wizard',
        release: 'v0.7',
        description:
          'Tutor com Gemini, contextualizado nas suas aulas, com fontes e sem revelar respostas em avaliações.',
      },
    ],
  },
  {
    label: 'Treinamento',
    items: [
      {
        label: 'Arena de Questões',
        to: '/app/questoes',
        icon: 'swords',
        release: 'v0.6',
        description:
          'Avaliações de múltipla escolha com gabarito protegido no servidor e correção comentada.',
      },
      {
        label: 'Simulados',
        to: '/app/simulados',
        icon: 'target',
        release: 'v0.7',
        description: 'Simulados com formato, pesos, penalidades e duração reais do edital.',
      },
      {
        label: 'Bestiário de Erros',
        to: '/app/erros',
        icon: 'slime',
        release: 'v0.7',
        description: 'Coleção dos seus erros para revisão direcionada.',
      },
      {
        label: 'Revisões',
        to: '/app/revisoes',
        icon: 'cycle',
        release: 'v0.7',
        description: 'Revisão espaçada e flashcards.',
      },
    ],
  },
  {
    label: 'Evolução',
    items: [
      {
        label: 'Observatório',
        to: '/app/desempenho',
        icon: 'chart',
        release: 'v0.8',
        description: 'Indicadores calculados a partir de eventos reais, com período e denominadores.',
      },
      { label: 'Meu Herói', to: '/app/heroi', icon: 'helmet' },
      {
        label: 'Árvore de Habilidades',
        to: '/app/heroi/habilidades',
        icon: 'tree',
        release: 'v0.9',
        description:
          'Competências desbloqueadas por evidências de avaliação, sem bloquear conteúdo obrigatório.',
      },
      {
        label: 'Conquistas',
        to: '/app/conquistas',
        icon: 'trophy',
        release: 'v0.9',
        description: 'Salão de conquistas por marcos reais de aprendizagem.',
      },
    ],
  },
  { label: 'Sistema', items: [{ label: 'Configurações', to: '/app/configuracoes', icon: 'gear' }] },
];

export const FUTURE_ITEMS = NAV.flatMap((g) => g.items).filter((i) => i.release);

export const ADMIN_ITEM: NavItem = { label: 'Painel Administrativo', to: '/admin', icon: 'shield' };
