# AGENTS.md — Concurso Legacy

Guia para qualquer agente de código que trabalhe neste repositório.

1. Leia `README.md` e `docs/00_DECISOES.md` antes de alterar código.
2. Comandos: `npm run dev`, `npm run verify` (lint, typecheck, testes, build, segredos), `npm run test:e2e`.
3. Camadas: `src/` não importa `server/`. Regras de negócio críticas ficam no servidor; o cliente valida apenas para UX com os mesmos schemas de `shared/`.
4. Toda rota de API: autenticação quando privada, validação Zod, posse por recurso, resposta `{ data, error, requestId }`.
5. Testes de integração usam banco libSQL real em arquivo temporário (`tests/integration/helpers.ts`).
6. Não inventar dados, fontes, vídeos, questões ou estatísticas. Ausência de dados ≠ zero.
7. Gamificação só por eventos reais e idempotentes (`progress_events.dedupe_key`, `xp_events` único).
8. Segredos jamais em `VITE_*`, código, logs ou commits.
