# Entrega 06 — Central de Atendimento, Central de Operações e telas no novo protótipo (v0.5.0)

## Objetivo

Reproduzir os sete protótipos enviados com funcionalidade real:

1. **Central de Atendimento** do usuário (nova).
2. **Central de Operações** para a equipe (nova).
3. Nova **Central da Jornada**.
4. Novos **Meu Dia**, **Missões**, **Atlas dos Concursos** e **Arquivo Real — Editais**.

## Implementado

### Central de Atendimento (`/app/suporte`)

- **Topo:** saudação com cena original em pixel art (atendente de fone, estante, estandarte, janela ao entardecer) e o cartão "Oráculo do Suporte".
- **Indicadores:** 6 KPIs com variação ▲/▼ — tickets abertos, em atendimento, resolvidos em 7 dias, SLA no prazo, tempo médio da 1ª resposta e CSAT.
- **Gráficos e painéis:**
  - Volume de Tickets: barras com a linha de SLA.
  - Tickets por Categoria (rosca).
  - SLA por Prioridade.
  - Atendimentos Hoje.
  - Equipe de Suporte, com status online.
  - Prioridades da Fila (P1–P3).
- **Listas e atalhos:**
  - Meus Tickets Recentes, com abas por status e barra de SLA.
  - Indicadores Operacionais.
  - Principais Assuntos.
  - Últimas Atualizações (notas de versão reais).
  - Ações Rápidas.
- **Outras telas:**
  - **Minhas Solicitações:** busca e abas.
  - **Chamado:** conversa, cancelamento e avaliação de 1 a 5 estrelas. Responder reabre um chamado resolvido.
  - **Base de Conhecimento:** busca, categorias e voto "ajudou?".

### Central de Operações (`/admin/operacoes`, só administradores)

- **Visão Geral:**
  - Cena e Ações Rápidas.
  - 6 KPIs: abertos, em atendimento, resolvidos hoje (comparado a ontem), atrasados no SLA, tempo médio de resposta e taxa de resolução.
  - Distribuição por Status.
  - Indicadores de SLA com metas.
  - Desempenho por Atendente.
  - Atividades Recentes.
  - Alertas e Pendências: SLA vencido, chamados aguardando o cliente há mais de 48 h e relatos de erro em aberto.
  - Resumo Operacional.
  - Período selecionável: 7, 30 ou 90 dias.
- **Abas:**
  - Solicitações: filtros e consulta por número.
  - Fila: "Atender próximo da fila" pega o chamado de maior prioridade e mais antigo.
  - Equipe.
  - Relatórios: área de evolução, status, categorias, prioridades e CSAT.
  - Base de Conhecimento: criar, editar, publicar e excluir com confirmação.
- **Chamado da equipe:** resposta pública ou nota interna, mudança de status e prioridade, e "Assumir/Soltar chamado".

### Missões (`/app/missoes`)

- Abas Diárias (5), Semanais (3) e Especiais (2), além de "Todas as Missões". Os cartões mostram progresso e recompensa (XP, moedas e cristais).
- Baú da Semana: resgatar 5 missões diárias destrava o baú.
- Sequência de Missões: segunda a domingo, com a sequência atual e a melhor.

### Meu Dia (`/app/hoje`)

- Navegação ‹ dia › e "Hoje".
- Resumo do Dia: anel com Meta, Realizado, Restante e Sessões, mais etapas, questões, revisões e tempo.
- Painéis Foco de Hoje e Próximos Compromissos: flashcards devidos, Bestiário, avaliações em aberto, próximo dia de estudo e prova.
- Agenda de Estudos em linha do tempo, com horários e o bloco "agora" em destaque. O horário de início fica salvo no perfil.
- Missões do Dia e Dica do Oráculo.

### Atlas dos Concursos (`/app/concursos`)

- **Abas e filtros:** abas Radar, Meus Concursos, Comparador e Calendário; busca, filtros de Nível e Situação, e "Cadastrar Concurso".
- **Radar:**
  - Meu Concurso Ativo, com cena original de um salão de colunas.
  - Resumo do Concurso: inscrições, prova, vagas e remuneração extraídas do edital aprovado.
  - Comparativo de Conteúdo: radar do peso no edital × seu acerto.
  - Outras Oportunidades: seus outros concursos, com "Tornar principal".
  - Incidência no Edital.

### Arquivo Real — Editais (`/app/editais`)

- **Indicadores:** editais no arquivo, em processamento, aprovados, versões/retificações e armazenamento.
- **Etapas e abas:**
  - Processamento do Edital em 7 etapas: Upload → Validação → Extração → Revisão → Aprovação → Pesquisa → Curso.
  - Abas Meus Editais (filtros Todos/Vigentes/Anteriores/Retificações e busca), Versões e Retificações, Extrações, Fontes e Citações.
- **Resumo e ações:** Resumo do Conteúdo (disciplinas, tópicos, questões) com o botão "Ver Conteúdo Programático". As ações completas de cada edital ficam no menu "⋯".

### Central da Jornada (`/app`)

- Data no título.
- Concurso Ativo com o herói diante do castelo e o progresso da jornada.
- 4 indicadores: Progresso do Curso, Cobertura, Acerto e Horas em 7 dias.
- Painéis:
  - Sequência de Estudos.
  - Meu Dia.
  - Missões de Hoje.
  - Próximo Marco da Jornada.
  - Atlas: busca e atalhos.
  - Arquivo Real.
  - Calendário do Concurso, com contagem D-xx.
  - Desempenho de Estudos.
  - Evolução Semanal.
  - Atividades Recentes: eventos reais de aulas, avaliações, editais, conquistas e baú.
- Barra de atalhos com 8 botões.

### Navegação e componentes

- **Barra lateral:** grupo **Suporte** (Central de Atendimento, Base de Conhecimento, Minhas Solicitações) e, para administradores, o grupo **Atendimento** (Central de Operações).
- **Kit de painéis:** `src/components/ui/Board.tsx` reúne título, painel com fita, KPI com variação, abas em pílula, barras, rosca, barras com linha, área, radar, estrelas e status.
- **Ícones:** 8 novos em pixel art — fone, tíquete, lupa, mais, download, balão de conversa, equipe e raio.
- **Cenas:** 2 novas — `support-desk.png` e `atlas-hall.png`, geradas por `scripts/art/scenes.py`.

## Banco de dados

- **Migração `0010_atendimento`:** tabelas `support_tickets`, `support_messages` e `kb_articles`.
- **Preferências:** `studyStart`, com padrão 08:00, para os perfis antigos.

## Testes

- `npm run verify`: lint, typecheck, 110 testes (5 novos de atendimento e missões), build e verificação de segredos no bundle — aprovado.
  - **Atendimento:** isolamento entre usuários (IDOR), numeração, e-mails, fila por prioridade, nota interna, SLA vencido, reabertura, CSAT, cancelamento e base de conhecimento.
  - **Missões:** baú semanal e idempotência.
- `npm run test:flows`: fluxo completo com auditoria de acessibilidade (axe) das telas novas — Meu Dia, Missões, Atlas, Arquivo Real, Central de Atendimento, chamado e Base de Conhecimento. Abre um chamado real pela interface — aprovado.
- `npm run test:e2e`: aprovado. A primeira execução falhou uma vez com o servidor ainda compilando a frio; as três seguintes passaram.

## Limitações

- As metas de SLA são fixas (D020), sem edição pelo painel.
- Os chamados ainda não aceitam anexos.
- O "tempo de estudo" continua estimado.
- "Outras oportunidades" do Atlas mostra apenas concursos que o usuário cadastrou: não há fonte oficial integrada de editais abertos. Filtros de área e UF dependem dessa fonte e não foram incluídos.
