/** Notas de versão exibidas em "Últimas Atualizações do Sistema" (registro real das entregas). */
import type { ChangelogEntryDto } from '../api.js';

export const CHANGELOG: ChangelogEntryDto[] = [
  {
    version: '0.10.1',
    date: '2026-12-11',
    kind: 'correcao',
    text: 'Convocação dos Mestres não falha mais com modelos que raciocinam antes de responder',
  },
  {
    version: '0.10.0',
    date: '2026-12-11',
    kind: 'novo',
    text: 'Salão jogável: ande com o seu herói, fale com os Mestres e enfrente duelos de conhecimento',
  },
  {
    version: '0.10.0',
    date: '2026-12-11',
    kind: 'novo',
    text: 'Estúdio do Mestre: personalidade, falas e modo de ensino (nível, método e tamanho das respostas)',
  },
  {
    version: '0.9.0',
    date: '2026-12-11',
    kind: 'novo',
    text: 'Salão dos Mestres: um tutor-personagem por disciplina, criado pela IA a partir do edital',
  },
  {
    version: '0.9.0',
    date: '2026-12-11',
    kind: 'novo',
    text: 'Mestres reaproveitados entre concursos sem gastar tokens e personalizáveis no editor do herói',
  },
  {
    version: '0.8.0',
    date: '2026-12-05',
    kind: 'novo',
    text: 'Seletor do concurso em estudo e reaproveitamento de disciplinas em comum',
  },
  {
    version: '0.8.0',
    date: '2026-12-05',
    kind: 'novo',
    text: 'Estúdio: mapa mental, infográfico e flashcards por aula, curso e concurso',
  },
  {
    version: '0.8.0',
    date: '2026-12-05',
    kind: 'atualizacao',
    text: 'Aulas com checkpoints, Feynman e mnemônicos; versões salvas sem perder conteúdo',
  },
  {
    version: '0.7.0',
    date: '2026-12-04',
    kind: 'novo',
    text: 'Novo tema Investigação Clássica e seção Aparência nas Configurações',
  },
  {
    version: '0.7.0',
    date: '2026-12-04',
    kind: 'atualizacao',
    text: 'Alto contraste, densidade, tamanho do texto e movimento reduzido salvos na conta',
  },
  {
    version: '0.6.0',
    date: '2026-12-04',
    kind: 'atualizacao',
    text: 'Novo visual do Planejador, Academia, Forja e Biblioteca',
  },
  {
    version: '0.6.0',
    date: '2026-12-04',
    kind: 'novo',
    text: 'Biblioteca com aula selecionada e baralhos de flashcards',
  },
  {
    version: '0.5.0',
    date: '2026-12-04',
    kind: 'novo',
    text: 'Central de Atendimento: chamados, SLA, satisfação e Base de Conhecimento',
  },
  { version: '0.5.0', date: '2026-12-04', kind: 'novo', text: 'Missões semanais, especiais e baú da semana' },
  {
    version: '0.5.0',
    date: '2026-12-04',
    kind: 'atualizacao',
    text: 'Novos Meu Dia, Atlas dos Concursos e Arquivo Real',
  },
  {
    version: '0.4.1',
    date: '2026-12-03',
    kind: 'atualizacao',
    text: 'Testes de e-mail e CAPTCHA no Painel Admin',
  },
  {
    version: '0.4.1',
    date: '2026-12-03',
    kind: 'atualizacao',
    text: 'Nova Central da Jornada e HUD do herói',
  },
  {
    version: '0.4.0',
    date: '2026-12-01',
    kind: 'novo',
    text: 'Chave Gemini própria, verificação de idade e políticas',
  },
  {
    version: '0.4.0',
    date: '2026-12-01',
    kind: 'novo',
    text: 'Importação de questões oficiais com gabarito',
  },
  { version: '0.3.0', date: '2026-11-27', kind: 'novo', text: 'Mapa de Incidência e Campanha da Central' },
];
