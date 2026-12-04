# Entrega 07 — Redesign do Reino: Planejador, Academia, Forja e Biblioteca (v0.6.0)

## Objetivo

Reformular com alta fidelidade quatro telas, seguindo os protótipos, as pranchas de UI Kit e os tokens enviados:

- Planejador Inteligente de Estudos.
- Academia Legacy.
- Forja do Conhecimento.
- Biblioteca do Legado.

Todas usam só dados reais.

## Telas

### Planejador

- **Abertura:** faixa com o castelo, o título em fita e o cartão do concurso ativo.
- **"Seu Plano de Estudos":** o Oráculo no gabinete e 6 KPIs do kit — horas por semana, data da prova, cobertura do edital, aderência ao plano, tempo por dia e revisão reservada.
- **Abas:** Edital, Incidência, Adaptativo e Calendário.
- **Disciplinas do Plano:** tabela com prioridade, minutos, domínio (seu acerto), barras de incidência e justificativa.
- **Painéis:**
  - Distribuição semanal.
  - Observações e restrições.
  - Recomendações do Oráculo.
  - Agenda de hoje com horários.
  - Calendário do ciclo.
  - Missões diárias.
  - Metas da semana com aderência.
- **Barra de ações:** Ajustar restrições, Conversar com o Oráculo, Prévia do ciclo, Aprovar plano e Iniciar estudo.
- **Histórico:** as versões do plano continuam abaixo.

### Academia

- **Abertura e abas:** faixa com cena e concurso ativo, e abas Catálogo, Meus Cursos, Planos de Aula e Forja.
- **Destaque:** o Oráculo no gabinete, o pergaminho "Cursos personalizados" e a lista de recursos.
- **Cursos:** os cartões existentes, com o ornamento de coroa no rodapé.

### Forja

- Abertura com a trilha "Arquivo Real › Processar Edital".
- Bloco "Pronto para forjar" com o castelo, a porcentagem e a barra segmentada de 9 etapas, ao lado do concurso ativo.
- As etapas usam os selos de status do kit.

### Biblioteca

- **Abertura e abas:** abertura com o Oráculo, contadores (vídeos, resumos, referências, flashcards) e abas Videoteca, Resumos, Referências e Flashcards.
- **Busca e filtros:** busca, filtro por disciplina e ordenação (relevância, mais recentes, mais curtos, mais longos).
- **Videoteca:** cartões com selo "Curadoria", botão de play e duração. O painel lateral "Aula Selecionada" mostra o resumo da aula, as fontes da aula e os materiais (resumo completo e flashcards da aula).
- **Baralhos:** a aba Flashcards mostra os baralhos por aula (total e devidos hoje), com "Revisar agora".

## Componentes criados

- `src/components/ui/Realm.tsx`:
  - `RealmBanner`, `ActiveContestCard`, `RealmTabs`.
  - `StatusChip`, `KitKpi`, `KitPanel`.
  - `KitBar`, `StepBar`, `ActionBar`.
- **Nova cena:** `src/assets/scenes/study-hall.png` (gabinete do Oráculo), gerada por `scripts/art/scenes.py`.
- **Tokens de cor:** `deep`, `line`, `paper-soft`, `paper-line`, `purple-deep`, `green-deep`, `blue-deep` e `red-deep`, em `src/styles/index.css`.

## Arquivos modificados

- **Páginas:**
  - `src/features/planner/PlannerPage.tsx`
  - `src/features/academia/AcademiaPage.tsx`
  - `src/features/academia/ForgePage.tsx`
  - `src/features/library/LibraryPage.tsx`
- **Componentes, estilo e domínio:**
  - `src/features/gamification/MissionList.tsx`: botão compacto.
  - `src/styles/index.css`
  - `shared/domain/changelog.ts`
- **Servidor e contrato:** `server/services/academia.ts` e `shared/api.ts`. A Biblioteca ganhou `decks`.
- **Testes:** `tests/flows/fluxos.spec.ts`.
- **Versão e documentação:** README, D021 e versão 0.6.0.

## Banco de dados e dependências

- Nenhuma migração e nenhuma dependência nova.

## Testes

- `npm run verify` — aprovado:
  - lint e typecheck;
  - 110 testes;
  - build;
  - verificação de segredos no bundle.
- `npm run test:flows` — aprovado: fluxo completo com auditoria de acessibilidade (axe) de Planejador, Academia, Forja e Biblioteca.
  - O axe encontrou uma tabela rolável sem foco de teclado no Planejador.
  - Corrigido com `tabIndex` e `role="region"`.
- `npm run test:e2e` — passou nas reexecuções, mas teve duas falhas:
  1. As primeiras execuções esbarraram no limite de 10 cadastros por hora por IP no banco local, depois de muitas rodadas no mesmo dia. Limpei a tabela `rate_limits` do banco local.
  2. Depois disso, houve uma falha pontual de tempo na primeira navegação, com o servidor compilando a frio.
- **Videoteca com vídeos:** o banco de demonstração não tem vídeos. Validei o layout só localmente, injetando vídeos de teste na resposta da API, sem console errors. Esses dados de teste não foram salvos nem entregues.
- **Capturas:** feitas em desktop (1600×900) e celular (390×844).

## Pendências

- A troca de fontes do token (Inter nos títulos) não foi aplicada (D021).
- Itens dos protótipos sem dados no sistema ficaram de fora:
  - favoritos (estrela);
  - "mais assistido";
  - notas rápidas;
  - materiais salvos.
- Logos de terceiros dos protótipos foram substituídos pelo ícone de alvo e pela flâmula com coroa.
- No Planejador, nomes longos de disciplinas quebram em duas linhas na tabela em telas médias.
