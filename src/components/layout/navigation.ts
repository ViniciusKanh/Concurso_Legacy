import type { IconName } from '@/components/pixel/PixelIcon';

export interface NavItem {
  label: string;
  to: string;
  icon: IconName;
  /** Versão do roadmap em que o módulo será entregue; ausente = disponível. */
  release?: string;
  /** Subitem exibido recuado, com seta (ex.: seções do Meu Herói). */
  sub?: boolean;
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
      },
      {
        label: 'Mapa da Jornada',
        to: '/app/jornada',
        icon: 'map',
      },
      {
        label: 'Missões',
        to: '/app/missoes',
        icon: 'flag',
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
      },
      {
        label: 'Inteligência de Bancas',
        to: '/app/bancas',
        icon: 'temple',
      },
      { label: 'Provas Anteriores', to: '/app/bancas/provas', icon: 'scroll', sub: true },
      { label: 'Mapa de Incidência', to: '/app/bancas/incidencia', icon: 'chart', sub: true },
    ],
  },
  {
    label: 'Preparação',
    items: [
      {
        label: 'Planejador de Estudos',
        to: '/app/planejador',
        icon: 'calendar',
      },
      {
        label: 'Academia Legacy',
        to: '/app/academia',
        icon: 'cap',
      },
      { label: 'Forja do Conhecimento', to: '/app/academia/forja', icon: 'anvil', sub: true },
      {
        label: 'Biblioteca',
        to: '/app/biblioteca',
        icon: 'books',
      },
      { label: 'Salão dos Mestres', to: '/app/salao', icon: 'users' },
      {
        label: 'Oráculo IA',
        to: '/app/oraculo',
        icon: 'wizard',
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
      },
      {
        label: 'Simulados',
        to: '/app/simulados',
        icon: 'target',
      },
      {
        label: 'Bestiário de Erros',
        to: '/app/erros',
        icon: 'slime',
      },
      {
        label: 'Revisões',
        to: '/app/revisoes',
        icon: 'cycle',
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
      },
      { label: 'Meu Herói', to: '/app/heroi', icon: 'helmet' },
      {
        label: 'Árvore de Habilidades',
        to: '/app/heroi/habilidades',
        sub: true,
        icon: 'tree',
      },
      {
        label: 'Conquistas',
        to: '/app/conquistas',
        icon: 'trophy',
      },
    ],
  },
  {
    label: 'Suporte',
    items: [
      { label: 'Central de Atendimento', to: '/app/suporte', icon: 'headset' },
      { label: 'Base de Conhecimento', to: '/app/suporte/base', icon: 'openbook' },
      { label: 'Minhas Solicitações', to: '/app/suporte/chamados', icon: 'ticket' },
    ],
  },
  { label: 'Sistema', items: [{ label: 'Configurações', to: '/app/configuracoes', icon: 'gear' }] },
];

/** Grupo exibido só para a equipe (administradores). */
export const STAFF_GROUP: NavGroup = {
  label: 'Atendimento',
  items: [{ label: 'Central de Operações', to: '/admin/operacoes', icon: 'headset' }],
};

export const FUTURE_ITEMS = NAV.flatMap((g) => g.items).filter((i) => i.release);

export const ADMIN_ITEM: NavItem = { label: 'Painel Administrativo', to: '/admin', icon: 'shield' };
