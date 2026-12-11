# Entrega 10 — Salão dos Mestres (v0.9.0)

> Decisão: **D024** em `docs/00_DECISOES.md`.

## 1. Objetivo

Transformar cada disciplina do edital em um **Mestre-tutor** com personalidade e aparência próprias, reunidos numa sala em pixel art onde andam e conversam entre si. Os Mestres são criados pela Gemini a partir do edital, ficam salvos e são **reaproveitados** em outros concursos com disciplina equivalente.

## 2. A ideia original, elaborada

| Pedido                                         | Como ficou                                                                                                                                                                  | Por quê                                                                                               |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| "Vários agentes de IA, um por matéria"         | Um **Mestre** por disciplina: persona + aparência salvas, conversando pelo motor do Oráculo                                                                                 | Agentes autônomos multiplicariam custo e risco; a persona dá a mesma experiência com custo previsível |
| "Criados automaticamente ao importar o edital" | Botão **Convocar Mestres** depois da aprovação do programa: **uma** chamada à Gemini cria todos os que faltam                                                               | O usuário controla quando gasta tokens da própria chave                                               |
| "Sala virtual, andando e interagindo"          | **Salão dos Mestres**: passeio, encontros e balões de fala; clique num Mestre para ver a ficha e conversar                                                                  | Falas pré-geradas → assistir não gasta tokens                                                         |
| "3D ou 2D com a estética do app"               | 2D pixel art 16 bits, mesmo compositor do herói                                                                                                                             | A identidade aprovada proíbe RPG 3D realista                                                          |
| "Gama de personalizações"                      | Catálogo do avatar (6 tons de pele, 7 penteados, 7 cores de cabelo, 5 de olhos, 4 trajes, 7×7 combinações de cores, capa, 7 acessórios e 6 itens) + nome e título editáveis | A IA só escolhe dentro do catálogo (validado)                                                         |
| "Reaproveitar em outros editais"               | Reaproveitamento automático por equivalência de disciplina (sem IA), "Trazer", "Trocar Mestre" e Guilda                                                                     | Português do BB e da Caixa é o mesmo Mestre                                                           |
| Concurso do BB sem edital novo                 | Funciona com o edital anterior aprovado; quando o novo sair, reconvocar cria só o que mudou                                                                                 | Idempotência por disciplina                                                                           |

## 3. Implementação

- **Banco (migração `0012_salao_dos_mestres`, aditiva):** `tutors`, `tutor_assignments` (uma linha por disciplina) e `oracle_conversations.tutor_id`.
- **Servidor:** `server/services/tutors.ts` (salão, convocação, reaproveitamento, personalização, designação, contexto da conversa, exportação); `server/services/oracle.ts` aceita `tutorId`.
- **API:** `GET /api/tutors/hall[?positionId]`, `POST /api/tutors/convoke` (`{ positionId, newFor? }`, cota `ai:mestres` 4/min e 20/dia), `PATCH /api/tutors/:id`, `PUT /api/tutors/subjects/:id`, `GET /api/tutors/:id/conversations`; conversa via `POST /api/oracle/messages` com `tutorId`.
- **Contratos:** `shared/schemas/tutor.ts` (Zod), DTOs em `shared/api.ts`.
- **Cliente:** `src/features/tutors/` — `TutorHallPage`, `HallRoom` (sala), `hallSim` (simulação determinística), `TutorChat`, `TutorEditor`; rota `/app/salao`; item no menu (Preparação) e botão no Atlas dos Concursos. `Modal` ganhou `size="lg"`.
- **Versão:** 0.9.0 (package, `server/version.ts` — que estava em 0.6.0 —, README e notas de versão).

## 4. Testes executados

| Comando                                                               | Resultado                                                                               |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `npm run verify` (lint, typecheck, Vitest, build, segredos no bundle) | ✅ 24 arquivos, 153 testes                                                              |
| `npm run test:e2e` (desktop 1440 e celular 390)                       | ✅ 2/2 — inclui o estado vazio do Salão                                                 |
| Capturas com banco descartável e personas de demonstração             | ✅ sem erros de console; sem rolagem horizontal em 390 px; movimento reduzido detectado |

Novos testes: `tests/integration/tutors.test.ts` (convocação com 1 chamada e consumo registrado, idempotência, reaproveitamento sem IA, aparência fora do catálogo descartada, personalização, IDOR, conversa com persona e programa, separação do Oráculo, troca de Mestre bloqueada, Mestre novo sob pedido, exportação e exclusão da conta) e `tests/unit/hall-sim.test.ts`.

> As capturas usam um banco descartável e **personas escritas à mão** (sem chamada real à Gemini). Ainda não houve teste com a Gemini real.

## 5. Evidências

![Salão](img/10/01-salao.png)
![Encontro no salão](img/10/02-conversa-no-salao.png)
![Conversa com um Mestre](img/10/03-conversa-com-mestre.png)
![Personalizar](img/10/04-personalizar.png)
![Celular](img/10/05-celular-390.png)

## 6. Limitações e próximos passos

- Validar a convocação com a Gemini real (qualidade e variedade das personas; tempo da chamada com 8–16 disciplinas).
- Falas do salão são genéricas por regra; uma "conversa de salão" contextual (ex.: Mestres comentando o seu desempenho) exigiria IA ou regras determinísticas sobre o Observatório.
- Próximas ideias: Mestre sugere a próxima aula/revisão da disciplina; "Conselho dos Mestres" para dúvidas entre disciplinas; humor do Mestre conforme o seu acerto real (sem penalizar descanso).
- A regra de equivalência D023 considera "Matemática" ≈ "Matemática Financeira"; mitigado pelo botão "Novo".

## 7. Como rodar

```bash
npm run db:migrate   # aplica 0012_salao_dos_mestres
npm run dev          # /app/salao
```

Fluxo: cadastre o concurso → aprove o programa no Arquivo Real → Salão dos Mestres → Convocar Mestres.
