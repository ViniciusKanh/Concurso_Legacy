# Entrega v0.2 — Academia do Reino

## 1. Objetivo

Concluir as telas restantes dos protótipos com funcionamento real: Academia (catálogo, disciplina e módulos, plano de aula, aula), Forja do Conhecimento, Arena (avaliação e resultado comentado), Simulados, Bestiário de Erros, Revisões, Meu Dia, Missões, Conquistas, Biblioteca e Inteligência de Bancas — e ligar Central, Mapa da Jornada, Árvore de Habilidades, Planejador e Observatório aos dados novos.

## 2. Requisitos atendidos

- Edital aprovado → curso por disciplina → módulos → plano de aula → aula completa → avaliação → revisão (12_ARQUITETURA_PEDAGOGICA).
- Aula com objetivos, pré-requisitos, duração, introdução, contextualização, teoria, definição, características, esquema, exemplos, contraexemplos, comparação, exercícios guiados, erros frequentes, resumo, flashcards, referências e avaliação (13_GERACAO_DE_AULAS).
- Videoaulas reais pela YouTube Data API, sem inventar IDs; aula utilizável sem vídeo (14_INTEGRACAO_YOUTUBE).
- Avaliação de múltipla escolha com gabarito no servidor, correção determinística e comentada; simulados com distribuição do edital, tempo e penalidade (15_AVALIACOES_SIMULADOS).
- Gamificação por eventos reais e idempotentes; descanso não penalizado; nada bloqueado por XP (17_GAMIFICACAO).
- Pesquisa de banca com fontes registradas; provas só com link verificável (10_INTELIGENCIA_DE_BANCAS).

## 3. Banco

Migração `drizzle/0007_academia.sql`: `course_subjects`, `course_modules`, `lessons`, `lesson_progress`, `lesson_videos`, `questions`, `attempts`, `attempt_answers`, `flashcards`, `wallet_events`, `board_reports`. Catálogo de conquistas ampliado para 12 (semeado por `db:migrate`).

## 4. API nova

`/api/academia`, `/api/academia/subjects/:id(/structure)`, `/api/lessons/:id` (`/generate`, `/quiz`, `/videos`, `/steps`, `/attempt`), `/api/library`, `/api/arena` (`/practice`, `/generate`, `/bestiary`), `/api/simulados`, `/api/bestiary`, `/api/attempts/:id` (`/answers`, `/submit`, `/result`), `/api/reviews(/:id)`, `/api/missions(/claim)`, `/api/achievements`, `/api/wallet`, `/api/today`, `/api/skills`, `/api/bancas(/research)`.

## 5. Testes

- `npm run verify`: lint, tipos, 90 testes (unitários e integração, com Gemini simulada), build e varredura de segredos — aprovados.
- `npx playwright test`: E2E desktop e celular — aprovados.
- `npm run docs:capture`: 29 telas desktop + 9 celular regeneradas com a conta fictícia.

## 6. Limitações

- Questões oficiais de provas anteriores ainda não são importadas: todas as questões são inéditas geradas por IA (marcadas como tal).
- Plano de estudos é calculado (não há versão aprovada/histórico de replanejamento).
- Tempo de estudo é estimado por etapas de aula e duração das avaliações.
- Moedas e cristais ainda não têm uso (sem inventário/loja).
- A geração real pela Gemini não foi testada a partir do ambiente de desenvolvimento (sem chave real); os fluxos foram validados com respostas simuladas.

## 7. Implantação

```bash
npm run db:migrate
git push
```
