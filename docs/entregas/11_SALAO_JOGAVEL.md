# Entrega 11 — Salão jogável, Duelo do Mestre e Estúdio (v0.10.0)

> Decisão: **D025** em `docs/00_DECISOES.md`. Continua a Entrega 10 (Salão dos Mestres).

## 1. Objetivo

Deixar o Salão dos Mestres com interação de videogame: herói controlável, diálogo de RPG, duelos de conhecimento com recompensa real, vínculo com cada Mestre e um estúdio para ajustar como cada um ensina.

## 2. O que mudou

| Área     | Antes (v0.9)                            | Agora (v0.10)                                                                                            |
| -------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Salão    | Mestres passeando; clique abria a ficha | Você anda com o seu herói (setas/WASD, clique ou toque), chega perto, vê "!" e aperta **E**              |
| Conversa | Só chat lateral                         | Caixa de diálogo de RPG com menu: aprender, duelar, dica, estúdio, sair                                  |
| Desafio  | —                                       | **Duelo do Mestre**: questão inédita sobre o tópico menos treinado, correção com explicação, XP          |
| Relação  | —                                       | **Vínculo** 0–5 ♥ por interações reais; o tom do Mestre fica mais próximo                                |
| Estúdio  | Nome e aparência                        | Aparência com prévia andando, personalidade completa e **modo de ensino** que muda a instrução do modelo |
| Animação | Balanço vertical                        | Quadros de caminhada para herói e Mestres                                                                |

## 3. Implementação

- **Banco:** migração `0013_duelos_do_mestre` (tabela `tutor_duels`, aditiva).
- **Servidor (`server/services/tutors.ts`):** `startDuel`, `answerDuel`, `shuffleOptions`, vínculo (`bondFrom`, `bondStats`), modo de ensino na instrução do Mestre, Estúdio mesclando persona e ensino; prompt de convocação `mestres-v2`.
- **API:** `POST /api/tutors/:id/duels` (posse antes da cota; bloqueado em avaliação formal; cota `ai:duelo` 4/min e 60/dia) e `POST /api/tutors/duels/:id/answer` (30/min). `PATCH /api/tutors/:id` aceita `persona` e `teaching`.
- **Cliente:** `HallRoom` (modo jogo), `DialogueBox` (diálogo e duelo), `TutorEditor` (Estúdio), `hallSim` (herói, alcance de conversa e movimento), quadros de caminhada em `avatarCompose`/`HeroSprite`.
- **Exclusão/exportação:** duelos entram na exclusão da conta; vínculo e modo de ensino na exportação.

## 4. Testes executados

| Comando                                                         | Resultado                                                 |
| --------------------------------------------------------------- | --------------------------------------------------------- |
| `npm run verify`                                                | ✅ 24 arquivos, 157 testes                                |
| `npm run test:e2e` (desktop e celular)                          | ✅ 2/2                                                    |
| Capturas (banco descartável, personas e questão escritas à mão) | ✅ sem erros de console; sem rolagem horizontal em 390 px |

Novos testes: duelo sem gabarito no navegador, reaproveitamento do duelo pendente sem IA, correção idempotente (repetir não muda nem paga de novo), isolamento entre contas (404), Estúdio refletindo na instrução do modelo (socrático/avançado/bordão), vínculo contando perguntas, herói parando e virando o Mestre próximo.

> Ainda não houve teste com a Gemini real (convocação e duelo).

## 5. Evidências

![Andando no salão](img/11/01-andando.png)
![Diálogo](img/11/02-dialogo.png)
![Duelo](img/11/03-duelo.png)
![Vitória](img/11/04-vitoria.png)
![Estúdio — ensino](img/11/05-estudio-ensino.png)
![Estúdio — personalidade](img/11/06-estudio-personalidade.png)
![Celular](img/11/07-celular.png)

## 6. Limitações e próximos passos

- Sem colisão entre personagens (atravessam-se), por simplicidade.
- Duelos não alimentam o Observatório nem a revisão espaçada; candidato a próxima fase (com cuidado para não misturar treino com avaliação formal).
- Ideias: "Conselho dos Mestres" (pergunta respondida por dois Mestres), missões semanais do salão, sons 8 bits (quando houver trilhas licenciadas).

## 7. Como rodar

```bash
npm run db:migrate   # aplica 0012 e 0013
npm run dev          # /app/salao
```
