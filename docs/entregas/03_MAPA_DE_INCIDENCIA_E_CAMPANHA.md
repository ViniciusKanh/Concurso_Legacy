# Entrega 03 — Mapa de Incidência, Aulas por Nível e Central da Campanha (v0.3.0)

## Objetivo
Concluir a tela **Mapa de Incidência de Assuntos** (fiel ao protótipo), permitir escolher modelos Gemini por papel no Laboratório de APIs, elaborar aulas adaptadas ao nível do candidato com leitura complementar aberta e redesenhar a **Central da Jornada** com foco na progressão.

## Funcionalidades
- **Provas Anteriores** (`/app/bancas/provas`): upload em partes de 2 MB ou importação por link (proteção SSRF); análise pelo Analista (`analista-v1`) via File API; somente a classificação é guardada e o PDF é apagado.
- **Mapa de Incidência** (`/app/bancas/incidencia`): incidência por disciplina e por assunto, tendência, evolução anual, dificuldade, legenda, insights, Dica do Oráculo; fallback para o edital; botões Voltar, Ver Provas, Gerar Relatório (Oráculo) e Aplicar ao Plano.
- **Planejador com incidência** (`?incidencia=1`): peso = questões do edital × (1 + participação histórica × 5).
- **Modelos por papel** no Laboratório: Criação de conteúdo e Tutoria, com escolha manual ou automática ("mais poderoso/mais rápido disponível") validada por geração real.
- **Aulas por nível** (Básico/Intermediário/Avançado) com sugestão explicada e reescrita confirmada; prompt `professor-v2`.
- **Leitura complementar** da Wikipédia (API pública, CC BY-SA).
- **Central da Jornada**: Continue sua Campanha, Mapa das Disciplinas (castelos por módulo), Ritmo do Herói.

## Banco
Migração `0008_provas_e_niveis`: `lessons.level`, `lesson_readings`, `past_exams`, `past_exam_chunks`, `past_questions`; provider `wikipedia` em `ai_usage`. Exportação e exclusão de conta cobrem as novas tabelas.

## APIs novas
`GET/POST /api/provas`, `POST /api/provas/link`, `PUT /api/provas/:id/chunks/:idx`, `POST /api/provas/:id/finalize`, `POST /api/provas/:id/analyze`, `DELETE /api/provas/:id`, `GET /api/incidencia`, `POST /api/lessons/:id/readings`, `POST /api/lessons/:id/generate {level}`, `PUT /api/admin/settings/gemini-role`, `POST /api/admin/lab/gemini/auto`.

## Testes executados
- `npm run verify` (lint, typecheck, 95 testes Vitest, build, verificação de segredos no bundle): aprovado.
- `npm run test:e2e` (Playwright): 2 aprovados.
- `npm run docs:capture`: prints atualizados em `docs/media/screens` (inclui `29-mapa-de-incidencia` e `30-provas-anteriores`).
- Novos testes de integração: `tests/integration/provas.test.ts` (fallback do edital, análise + incidência + tendência + IDOR, cadeia de modelos, sugestão de nível, parsing da Wikipédia).

## Limitações
- Provas escaneadas sem texto podem falhar na classificação.
- A ordenação "mais poderoso" é heurística; a disponibilidade é confirmada por teste real.
- Nenhuma chamada real à Gemini/Wikipédia foi feita nos testes (respostas simuladas).

## Execução
`npm run db:migrate` (aplica a 0008 no Turso) antes do push/deploy.
