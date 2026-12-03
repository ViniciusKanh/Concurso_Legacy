# Missão 01 — Fundação do Reino (v0.1)

Relatório de entrega para validação técnica, visual e funcional pelo ChatGPT.
Data: 03/12/2026 · Autor: Vinicius · Ambiente de testes: Linux (Node 22.23, Chrome).

## 1. Resumo executivo

Base real e funcional do Concurso Legacy: projeto Vite + React + TypeScript, API única em Vercel Function, banco libSQL/Turso com migração versionada, **autenticação própria** (decisão D009), cadastro, login, logout, recuperação de senha e verificação de e-mail (envio bloqueado por falta de provedor), onboarding em 8 etapas persistido, AppShell temático (sidebar, HUD, navegação móvel), Central da Jornada com dados reais e estados vazios, cadastro e gestão de concursos, Meu Herói (avatar), Configurações (perfil, disponibilidade, acessibilidade, exportação e exclusão de conta) e um Design System RPG com pixel art autoral.

**Status: concluída com ressalvas.** Não foram executados deploy de preview nem testes contra Turso remoto (sem credenciais/autorização). Ver §11 e §15.

## 2. Referências consultadas

Base de conhecimento do Projeto: `00_DECISOES`, `02_IDENTIDADE_VISUAL`, `03_DESIGN_SYSTEM`, `04_MAPA_DE_TELAS`, `05_REQUISITOS_FUNCIONAIS`, `06_REGRAS_DE_NEGOCIO`, `07_ARQUITETURA`, `08_BANCO_DE_DADOS`, `17_GAMIFICACAO`, `19_SEGURANCA_E_TESTES`, `20_ROADMAP_BACKLOG`. Instruções do projeto e as 20 imagens anexadas (16 protótipos, paleta, brasão, ícone, logo horizontal).
Documentação externa: Vercel — Vite on Vercel e Vercel Functions (assinatura `fetch`, rewrites de SPA).

**Ausências:** `README.md`, `AGENTS.md`, `GEMINI.md` não existiam (repositório vazio) — foram criados. Os SVGs de marca citados em `02_IDENTIDADE_VISUAL.md` (`logo-horizontal-dark.svg` etc.) **não foram fornecidos**. Os documentos 01, 09–16 e 18 não foram necessários para o escopo da v0.1 e não foram lidos nesta missão.

## 3. Ferramentas de desenvolvimento

Node.js 22, npm, Git, ESLint, Prettier, Vitest e Playwright (Chrome).

## 4. Decisões arquiteturais

| Tema                | Decisão                                                                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação        | **D009 aprovada pelo idealizador**: auth própria mínima (scrypt + sessões opacas em Turso).                                                                                                                                               |
| API                 | Uma Vercel Function (`api/index.ts`) com roteador interno (`server/http/router.ts`). `vercel.json` reescreve `/api/:path*` → `/api` e o resto → `index.html`. O mesmo roteador roda no dev server via middleware Vite — sem `vercel dev`. |
| Banco               | Drizzle ORM + `@libsql/client`. Dev sem credenciais usa libSQL local (`file:.data/dev.db`); preview/produção **recusam** `file:` e exigem `TURSO_DATABASE_URL`.                                                                           |
| Camadas             | `shared/` (Zod + domínio) usado por cliente e servidor; ESLint bloqueia imports de servidor no cliente.                                                                                                                                   |
| Imports de servidor | `NodeNext` com extensão `.js` para executar na Vercel sem bundler próprio.                                                                                                                                                                |
| Pixel art           | Grades de caracteres → SVG (`PixelSprite`), molduras 9-slice por `border-image` com SVG gerado por script. Nenhum screenshot usado como UI.                                                                                               |
| Módulos futuros     | Itens do menu levam a `FuturePage` com a versão do roadmap; botões futuros com `aria-disabled` e rótulo da versão.                                                                                                                        |
| Gamificação         | XP total = soma de `xp_events` (único por evento/regra); nível = `100×(N−1)²`; moedas/cristais exibidos como "—" (não implementados). Nenhum XP é concedido na v0.1.                                                                      |

## 5. Dependências e justificativas

Produção: `react`/`react-dom` 19.3 (UI), `react-router` 8.5 (rotas), `@tanstack/react-query` 5 (estado de servidor), `zod` 4 (contratos compartilhados), `drizzle-orm` 0.45 + `@libsql/client` 0.18 (Turso), `@fontsource/pixelify-sans` (títulos, OFL) e `@fontsource-variable/inter` (corpo, OFL) — fontes servidas localmente (CSP `font-src 'self'`).
Desenvolvimento: `vite` 8, `@vitejs/plugin-react`, `tailwindcss`/`@tailwindcss/vite` 4, `typescript` ~6.0 (o `typescript-eslint` 8.74 suporta até <6.1; TS 7 não usado), `eslint` 10 + `typescript-eslint` + `eslint-plugin-react-hooks`, `prettier`, `vitest` 5, `@playwright/test` 1.65, `drizzle-kit`, `tsx`, `@types/*`.
**Não adicionados:** Zustand (sem estado global necessário), Recharts/PDF.js (sem gráficos/PDF na v0.1), Better Auth/Clerk (D009), qualquer SDK de IA.

## 6. Estrutura de diretórios

```
api/index.ts                      Vercel Function
server/{env.ts, auth/, db/, http/, security/, services/}
shared/{api.ts, domain/, schemas/}
src/{app/, assets/{brand,frames,sprites}/, components/{brand,layout,pixel,ui}/, features/{auth,contests,dashboard,hero,landing,legal,onboarding,profile,settings,system}/, lib/, styles/}
drizzle/0000_fundacao.sql
tests/{unit, integration, e2e}
scripts/{migrate.ts, generate-frames.mjs, check-bundle-secrets.mjs}
docs/{00_DECISOES.md, entregas/, assets/, brand/originais/, screenshots/}
prototypes/ (16 protótipos em WebP, referência)
```

108 arquivos de código/asset em `src/server/api/shared/tests/scripts`, ~6.000 linhas TS/TSX.

## 7. Telas implementadas

| ID      | Tela                                   | Rota                                                         | Estado                                                      |
| ------- | -------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- |
| T01     | Landing Page                           | `/`                                                          | Implementada                                                |
| T02     | Login                                  | `/login`                                                     | Implementada (Google: indisponível, sem credenciais OAuth)  |
| T03     | Cadastro                               | `/cadastro`                                                  | Implementada                                                |
| T04     | Recuperação de senha                   | `/recuperar`                                                 | Implementada; **envio de e-mail bloqueado**                 |
| T05     | Verificação de conta                   | `/verificar`                                                 | Implementada; **envio de e-mail bloqueado**                 |
| T06/T08 | Criação do Herói / Diagnóstico inicial | `/onboarding`                                                | Implementada (8 etapas)                                     |
| T07     | Perfil do Candidato                    | `/app/configuracoes` (aba Perfil; `/app/perfil` redireciona) | Implementada                                                |
| T09     | Central da Jornada                     | `/app`                                                       | Implementada                                                |
| T15     | Meus Concursos                         | `/app/concursos`                                             | Implementada (listar, definir principal, arquivar/reativar) |
| T17     | Cadastrar Concurso                     | `/app/concursos/novo`                                        | Implementada (manual)                                       |
| T73     | Perfil do Herói                        | `/app/heroi`                                                 | Implementação inicial (avatar, nível, XP)                   |
| T78     | Configurações                          | `/app/configuracoes`                                         | Implementada                                                |
| T79     | Central de IA                          | aba IA em Configurações                                      | Informativa (sem consumo ainda)                             |
| —       | Termos e Privacidade                   | `/termos`, `/privacidade`                                    | **Minutas sem validação jurídica**                          |
| —       | Módulos futuros (17 itens do menu)     | `/app/...`                                                   | `FuturePage` com versão prevista                            |

## 8. Componentes implementados

Estrutura: `AppShell`, `Sidebar` (recolhível, persistência local de preferência visual), `SidebarNav`, `HeroHUD`, navegação móvel (barra inferior + `Drawer`), `PageHeader`, `Breadcrumb`.
RPG: `PixelSprite`, `PixelIcon` (42 ícones), `HeroSprite` (paleta personalizável), `OracleSprite`, `PixelScene`, `PixelPanel`, `ParchmentCard`, `PixelButton`/`PixelLinkButton`/`FutureButton` (primary, secondary, ai, danger, gold, ghost; hover, active, disabled, loading, focus), `ProgressBar`, `XPBar`, `LevelBadge`, `CurrencyDisplay`, `QuestCard`, `AchievementBadge`, `StatusBadge`, `Tooltip`, `Ring`, `Logo` (horizontal, brasão, ícone).
Funcionais: `FormField`, `Input`, `PasswordInput` (mostrar/ocultar), `Select`, `Checkbox`, `Tabs` (WAI-ARIA, setas/Home/End), `Modal` (`<dialog>` nativo), `Drawer`, `ConfirmDialog`, `ToastProvider`/`useToast` (aria-live), `DataTable`, `EmptyState`, `ErrorState`, `LoadingState`, `Skeleton`, `ChoiceGrid`, `AvailabilityEditor`, `AvatarEditor`, `PasswordChecklist`.
Acessibilidade: link "Pular para o conteúdo", foco visível ciano, alvos ≥ 44 px, estados com texto (não só cor), preferências de movimento (sistema/reduzido/completo), texto ampliado e modo leitura sem ornamentos aplicados via `data-*` no `<html>`.

## 9. Banco de dados e migrações

Migração `drizzle/0000_fundacao.sql` (não destrutiva, aplicada em banco limpo nos testes e no dev):
`users`, `sessions`, `auth_tokens`, `profiles`, `contests`, `positions`, `progress_events` (único `user_id+dedupe_key`), `xp_events` (único `user_id+source_event_id+rule_version`), `achievements` (catálogo: 3 conquistas, nenhuma concedida), `user_achievements`, `audit_events`, `rate_limits`. Índices em FKs, `user_id`, `status`, datas.
Exclusão de conta remove filhos explicitamente em transação (não depende de `PRAGMA foreign_keys`).
**Não aplicada em Turso remoto** (sem credenciais).

## 10. Integrações e APIs

| Método    | Rota                                                                                            | Auth |
| --------- | ----------------------------------------------------------------------------------------------- | ---- |
| GET       | `/api/health`                                                                                   | —    |
| GET       | `/api/auth/session`                                                                             | —    |
| POST      | `/api/auth/signup`, `/login`, `/logout`, `/password/forgot`, `/password/reset`, `/email/verify` | —    |
| POST      | `/api/auth/email/resend`                                                                        | sim  |
| GET/PATCH | `/api/profile`                                                                                  | sim  |
| PUT       | `/api/profile/availability`, `/avatar`, `/preferences`                                          | sim  |
| POST      | `/api/onboarding/complete` (valida no servidor que as etapas foram salvas)                      | sim  |
| GET       | `/api/dashboard`                                                                                | sim  |
| GET/POST  | `/api/contests`                                                                                 | sim  |
| POST      | `/api/contests/positions/:id/primary`, `/api/contests/:id/archive`                              | sim  |
| GET       | `/api/account/export` · DELETE `/api/account` (senha + "EXCLUIR")                               | sim  |

Envelope `{ data, error, requestId }`, sem stack trace. Gemini, YouTube, e-mail e OAuth: **não integrados**.

## 11. Recursos não implementados

Envio de e-mails (provedor não decidido), login com Google, deploy Vercel, Turso remoto, upload/processamento de edital, jobs duráveis, Gemini, notificações, moedas/cristais, missões diárias com XP, todas as telas P0/P1 posteriores (Arquivo Real, Bancas, Planejador, Academia, Arena, Oráculo, Observatório etc.), job de limpeza de sessões expiradas e da tabela `rate_limits` (função `purgeExpiredSessions` existe, sem agendamento).

## 12. Testes executados (evidências reais)

| Gate                 | Comando                               | Resultado                                                                |
| -------------------- | ------------------------------------- | ------------------------------------------------------------------------ |
| Lint                 | `npm run lint`                        | ✅ 0 erros, 0 avisos                                                     |
| Typecheck            | `npm run typecheck`                   | ✅                                                                       |
| Unidade + integração | `npm test`                            | ✅ 5 arquivos, **31 testes** (libSQL real em arquivo temporário)         |
| Build                | `npm run build`                       | ✅ (aviso: chunk principal 522 kB / 159 kB gzip)                         |
| Segredos no bundle   | `npm run check:secrets`               | ✅ nenhum valor de segredo nem marcador de servidor em `dist/`           |
| E2E                  | `PW_CHROME_PATH=... npm run test:e2e` | ✅ 2/2 (desktop 1440 e mobile 390)                                       |
| Roteiro visual       | Playwright (Python) com 28 capturas   | ✅ sem erros de console além do 401 esperado do teste de senha incorreta |

Casos cobertos: cadastro (cookie HttpOnly/SameSite, hash scrypt, e-mail normalizado, duplicado com e sem maiúsculas, validações), login com mensagem idêntica para e-mail inexistente/senha errada, sessão persistente 30 dias, **logout invalida o token no servidor (replay → 401)**, rate limit por e-mail (429), rotas privadas → 401, CSRF sem cabeçalho / origem externa → 403, erros sem stack, recuperação com resposta idêntica para e-mail existente/inexistente, token de uso único e revogação de sessões após redefinir, onboarding incompleto → 422, persistência de perfil/disponibilidade/avatar/preferências, limites de disponibilidade e fuso inválido, **isolamento A/B (IDOR) em concursos**, `ownerId` forjado ignorado, data civil inexistente, arquivamento do principal, dashboard de usuário novo sem números fictícios, dias até a prova em data civil, exportação sem hash/tokens, exclusão com senha e confirmação, produção sem `TURSO_DATABASE_URL` → 503 sem vazar nomes, `file:` recusado em preview, progressão de nível, regras de senha, fuso horário de São Paulo.
E2E: guarda de rota com `?next=`, cadastro → onboarding → Central, recarga mantém sessão, cadastro de concurso, sem overflow horizontal, logout, login.

**Não executados:** testes contra Turso remoto, preview Vercel, teste automatizado de contraste (contraste avaliado visualmente; texto escuro `#292238` sobre `#F3E7C9` e pergaminho/ouro em fundo noturno), zoom 200% automatizado, leitores de tela reais.

## 13. Screenshots (telas reais)

`docs/screenshots/`: 01 landing 1440 · 02 login · 03 validação do cadastro · 04 cadastro preenchido (requisitos de senha) · 05–11 onboarding (boas-vindas, perfil, validação, áreas, disponibilidade, avatar, conclusão) · 12 Central sem concurso · 13 cadastrar concurso · 14 Central com concurso · 15 Meus Concursos · 16 Meu Herói · 17–18 Configurações · 19 módulo futuro · 20 Central 1920/1280 · 21 tablet 768 · 22 mobile 390 · 23 menu mobile · 24 erro de login mobile · 25 landing mobile · 26 cadastro mobile · 27 recuperação mobile.
Observação: nas capturas de página inteira no mobile, a barra de navegação fixa aparece no meio da imagem — artefato da captura, não do layout.

## 14. Problemas encontrados e corrigidos

1. Após o cadastro, o guarda `RedirectIfAuthenticated` mandava para `/app` antes do onboarding e ignorava `?next=` no login → o guarda passou a ser a fonte única do destino (onboarding pendente → `/onboarding`; senão `next` seguro, sem open redirect).
2. Erros de validação permaneciam após correção dos campos → erro do campo é limpo ao editar.
3. Estado inicializado dentro de `useEffect` (regra do React Compiler) → componentes internos com estado inicial.
4. Coluna "Descanso" estourava na Semana de Estudos → largura ajustada.
5. Bundle de 567 kB → divisão por rotas (páginas autenticadas sob demanda).

## 15. Limitações técnicas

- **Roteamento da API na Vercel não validado**: depende de a função receber o caminho original após o rewrite (comportamento documentado para rewrites, mas precisa de confirmação no preview).
- Imports `.js` no servidor e o binário nativo do libSQL precisam ser confirmados no build da Vercel.
- FKs `ON DELETE` dependem de `PRAGMA foreign_keys` no Turso — mitigado com exclusões explícitas.
- Fonte Pixelify Sans: o algarismo "5" lembra um "S" em títulos (ex.: "Etapa 5"); números críticos ficam em Inter, mas convém avaliar.
- Chunk principal de 522 kB (React, Router, Query, Zod).
- E-mail duplicado no cadastro revela existência de conta (exigência da missão: tratamento explícito); o login e a recuperação não revelam.
- Brasão/logos são imagens raster (não vetoriais) com fundo removido.

## 16. Riscos de segurança

| Risco                                         | Mitigação atual                                                | Pendência                               |
| --------------------------------------------- | -------------------------------------------------------------- | --------------------------------------- |
| Auth própria (superfície maior)               | scrypt, tokens HMAC, cookies seguros, CSRF, rate limit, testes | Revisão externa; 2FA futuro             |
| Sem e-mail → recuperação inviável em produção | resposta genérica, log de dev só local                         | Escolher provedor (D008)                |
| `rate_limits` cresce sem limpeza              | chaves hasheadas                                               | Agendar limpeza (cron Vercel)           |
| CSP com `style-src 'unsafe-inline'`           | necessário para estilos inline do React                        | Avaliar nonces                          |
| Termos/Privacidade                            | marcados como minuta                                           | Revisão jurídica e política de retenção |

## 17. Custos potenciais

v0.1 não gera custo de IA. Vercel (plano a definir) e Turso (plano a definir) dependem do volume; nenhum serviço pago foi contratado. Hash scrypt usa ~32 MiB e algumas dezenas de ms por login/cadastro (impacto pequeno em CPU ativa das Functions).

## 18. Execução local

```bash
npm ci
cp .env.example .env   # preencher AUTH_SECRET (≥ 32 caracteres)
npm run dev            # http://localhost:5173
npm run verify         # gates
npm run test:e2e       # requer Chrome/Chromium (PW_CHROME_PATH ou npx playwright install chromium)
```

## 19. Configuração Vercel (preparada, não executada)

1. Importar o repositório na Vercel (framework Vite; `vercel.json` já define build, `dist`, rewrites e cabeçalhos de segurança/CSP).
2. Criar bancos Turso separados para **preview** e **produção**; definir por ambiente: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET` (distinto por ambiente), `APP_ORIGIN` (produção). Não definir `AUTH_DEV_EMAIL_LOG`.
3. Aplicar migrações: `TURSO_DATABASE_URL=... TURSO_AUTH_TOKEN=... AUTH_SECRET=... npm run db:migrate`.
4. Deploy de preview → smoke: `/api/health`, deep link `/app/configuracoes`, cadastro/login/logout, cookie `Secure`.
5. Produção somente após aprovação explícita.

## 20. Pendências para a Missão 02

1. Credenciais e autorização para preview Vercel + Turso de preview; validar §15.
2. Decidir provedor de e-mail transacional e OAuth Google (D008).
3. Aprovar variantes da marca (D010) e encomendar assets da `docs/assets/ESPECIFICACAO_ASSETS.md`.
4. Decidir armazenamento privado de objetos e executor durável de jobs (D006) para o Arquivo Real.
5. v0.2: upload de edital, job real, extração Gemini com referência de página, conferência humana.

## 21. Matriz de rastreabilidade

| Requisito                                     | Classificação                                                 | Evidência                                                              |
| --------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| RF01 Autenticação, recuperação, sessão        | Implementado parcialmente                                     | Auth/sessão/logout/IDOR testados; envio de e-mail bloqueado            |
| RF02 Perfil e concurso ativo                  | Implementado e testado                                        | `profile-contests.test.ts`, E2E                                        |
| RF15 Analytics (estado sem dados)             | Implementado parcialmente                                     | Dashboard exibe "sem dados" ≠ zero (teste)                             |
| RF16 Gamificação (XP idempotente, cosméticos) | Implementado parcialmente                                     | Esquema único e regra de nível testada; nenhum evento concede XP ainda |
| RF17 Privacidade (exportar/excluir)           | Implementado e testado                                        | teste "privacidade (RF17)"; retenção pendente                          |
| RF03–RF14, RF18                               | Não implementado                                              | Roadmap v0.2–v0.8                                                      |
| RN04 Disponibilidade e descanso               | Implementado e testado (parte de cadastro)                    | Limite 12 h/dia, descanso sem penalidade                               |
| RN05 Conclusão ≠ domínio                      | Implementado parcialmente                                     | Indicadores nulos sem evidência                                        |
| RN08 XP virtual, sem bloqueio                 | Implementado parcialmente                                     | Moedas "—", nenhum conteúdo bloqueado por nível                        |
| RN09 Dono/escopo e autorização                | Implementado e testado                                        | IDOR A/B                                                               |
| RN10 Custos no servidor                       | Implementado parcialmente                                     | Rate limit; IA ausente                                                 |
| RN11 Sem dados inventados                     | Implementado e testado                                        | Dashboard sem números fictícios                                        |
| RN12 Auditoria                                | Implementado sem validação de execução dedicada               | `audit_events` gravado em todas as mutações; retenção pendente         |
| RN01–RN03, RN06, RN07                         | Não implementado                                              | Dependem de edital/avaliações                                          |
| T01, T02, T03, T06/T08, T09, T15, T17, T78    | Implementado e testado                                        | E2E + screenshots                                                      |
| T04, T05                                      | Implementado parcialmente / bloqueado por dependência externa | Provedor de e-mail                                                     |
| T07, T73                                      | Implementado e testado (T73 parcial)                          | Capturas 16–17                                                         |
| T79                                           | Implementado parcialmente                                     | Aba informativa                                                        |
| T10–T14, T16, T18–T72, T74–T77, T80           | Não implementado                                              | `FuturePage` identifica a versão                                       |
| Preview Vercel (CL-007)                       | Bloqueado por dependência externa                             | Credenciais/autorização                                                |
| Turso remoto (CL-005)                         | Implementado sem validação de execução                        | Migração testada em libSQL local                                       |

## 22. Informações para validação pelo GPT

Validar: fidelidade visual (capturas 14, 20–22 vs. protótipo "Central da Jornada"), honestidade dos estados vazios, ausência de funcionalidades simuladas, matriz acima, decisões D009/D010 e riscos do §16. Commit inicial: ver `git log` no repositório.

## Adendo — 03/12/2026, 14h: Administrador (D011)

- Migração `0001_papel_admin` (aditiva): `users.role`.
- `GET /api/admin/overview` (403 para não admin), página `/admin`, item de menu exibido só para admins, selo "Administrador" em Configurações.
- `npm run admin:grant -- <email> [--revoke]`.
- Testes: 32 (novo caso RBAC: 403 para usuário comum, autopromoção via `PATCH /api/profile` sem efeito, sem e-mails no payload, revogação). E2E 2/2. Captura `28-painel-admin-1440.webp`.
- Remote `origin` configurado para `https://github.com/ViniciusKanh/Concurso_Legacy.git` — **nenhum push realizado**.

## Adendo — 03/12/2026, 14h30: Central de configuração do servidor (D012)

- Aba **Configuração do servidor** em `/admin`: estado de cada variável (Turso, segurança, Gemini, YouTube, e-mail) sem nunca exibir valores secretos; botões **Testar conexão** para o banco e para a Gemini API (`models.get`, chave no cabeçalho `x-goog-api-key`, sem consumo de geração).
- APIs: `GET /api/admin/config`, `POST /api/admin/config/test/:target` (admin, rate limit 20/10 min).
- `npm run setup`: assistente de terminal que grava o `.env` local, oculta segredos, valida formatos e gera `AUTH_SECRET`.
- Testes: 34 (novos: nenhum segredo no payload, 403 para não admin, chave Gemini fora da URL, mapeamento de erros 403/404, modelo inválido). Captura `29-admin-configuracao-1440.webp`.

---

## Adendo 03/12/2026 — Central fiel ao protótipo, perfil, avatar, chaves no painel e Oráculo

**Pedido:** guardar as chaves na conta (painel), foto e mais dados no perfil, avatar mais rico, Central igual ao protótipo e Oráculo real (escopo escolhido: "Central + Oráculo real").

**Entregue**
- **Chaves no painel (D013):** `GEMINI_API_KEY` e `YOUTUBE_API_KEY` cadastradas em Administração › Configurações, cifradas (AES-256-GCM) na tabela `app_secrets`; interface somente escrita (mostra os 4 últimos caracteres); prioridade sobre o `.env`.
- **Perfil:** foto (PNG/JPEG/WebP, recorte e redução no navegador, ≤ 400 KB, verificação de assinatura no servidor, servida só ao dono), escolha avatar/foto, nome completo, bio, cidade/UF, ocupação e formação.
- **Forja do Herói:** avatar 32×40 por camadas com contorno automático — 6 tons de pele, 7 cabelos × 7 cores, olhos, 4 trajes × 7 cores primária/secundária, capa, 7 acessórios, 6 itens; Aleatório/Padrão; formato antigo convertido automaticamente.
- **Central da Jornada:** composição do protótipo — faixa de título com data, Minha Jornada (nicho de pedra, XP, dias na jornada, concursos, horas/semana, conquistas), Concurso Principal, Desempenho Geral (anéis + últimos 7 dias, sem fingir dados), Missões com barra segmentada, Semana de Estudos, Conquistas e 7 atalhos (Oráculo em destaque; módulos futuros identificados). HUD com cenário (árvore, herói, castelo) e lema.
- **Oráculo IA (D014):** chat com Gemini no servidor, histórico persistido, contexto do candidato tratado como dados, limites por usuário, consumo em `ai_usage`, Markdown seguro sem HTML, estados de indisponível/carregando/erro/vazio, exclusão de conversa com confirmação, layout responsivo.

**Banco:** migrações `0003_segredos_painel`, `0004_perfil_foto`, `0005_oraculo` — rodar `npm run db:migrate` no Turso antes de usar.

**Validação executada:** `npm run verify` (lint, typecheck, 59 testes unitários/integração, build, varredura de segredos no bundle) e E2E Playwright desktop + mobile — todos aprovados. A Gemini real não foi chamada a partir deste ambiente (sem rede para a API); os testes do Oráculo usam resposta simulada e o teste real deve ser feito pelo administrador após cadastrar a chave e escolher o modelo.

**Evidências:** `docs/screenshots/31` a `35`.

---

## Adendo 2 (03/12/2026) — Modelo Gemini em Configurações, recorte de foto e moldura dos protótipos

- **Gemini:** em Configurações, "Carregar modelos da API" lista os modelos da conta; cada modelo pode ser testado (geração mínima real) antes de ser ativado. "Testar conexão" sem modelo valida a chave listando os modelos (antes falhava com "nenhum modelo escolhido"). Rota de teste aceita `{ model }` opcional.
- **Foto:** novo ajuste de retrato (arrastar, zoom, teclado, grade de terços, prévias 120 px e 56 px), saída 384×384. Retrato quadrado sem cortes extras na Central.
- **Moldura:** cabeçalho com cena pintada (paisagem/biblioteca por rota) e herói do jogador sobreposto, bloco do jogador em moldura dourada, contadores e botões no estilo do jogo, lema em pergaminho; sidebar em pedra com painel interno, cabeçalhos dourados com filete, item ativo em barra dourada, subitem com seta e estandartes; fundo em muralha sutil.
- **Correção:** a cena do cabeçalho deixou de empurrar o conteúdo (conflito `relative`/`absolute`); URL temporária da foto não é mais revogada antes do carregamento.
- **Validação:** `npm run verify` (62 testes, build, varredura de segredos) e E2E desktop + mobile aprovados. Evidências `docs/screenshots/36` a `40`.

---

## Adendo 3 (03/12/2026) — Diagnóstico Gemini, captura automática, CI e deploy

- **Gemini:** erros agora trazem o motivo do Google (código, status e mensagem), com tradução para os casos comuns (cota gratuita zerada, chave inválida, modelo sem saída de texto). A lista esconde modelos que não servem para chat e ordena os "Flash" estáveis primeiro, com um recomendado. Novo `npm run gemini:diagnose`. Não foi possível testar contra a API real a partir do ambiente de desenvolvimento (sem rede para a Gemini).
- **Captura:** `npm run docs:capture` (servidor isolado, banco descartável e conta fictícia) gera prints desktop/celular, GIF e vídeo em `docs/media/`; também disponível como workflow manual.
- **CI:** `.github/workflows/ci.yml` (verify + E2E) e `docs.yml` (captura).
- **Deploy:** `npm run env:vercel` gera o `.env.vercel`, cria a `SECRETS_ENCRYPTION_KEY` e recifra as chaves do painel (o mesmo banco funciona no PC e na Vercel). CSP passa a permitir `blob:` em imagens (prévia do recorte de foto).
- **Validação:** 64 testes, build, varredura de segredos e E2E desktop + mobile aprovados; captura executada com sucesso (vídeo não gerado neste ambiente por incompatibilidade local do ffmpeg).

---

## Adendo 4 (03/12/2026) — Deploy na Vercel, Gemini resiliente e login permanente

- **Vercel:** `/api/health` informa os nomes das variáveis ausentes/inválidas (nunca valores); variáveis vazias passam a contar como ausentes.
- **Gemini:** diagnóstico real do administrador mostrou chave válida e modelos sobrecarregados (503) ou aposentados (404). Agora: retentativas automáticas em 503 (até 2, com espera crescente), tempo limite menor, **modelo reserva** configurável usado pelo Oráculo, lista sem modelos de transcrição/imagem/agentes e ordenação com Flash-Lite e “-latest” primeiro.
- **Sessão:** “Manter conectado” marcado por padrão; sessão deslizante de 400 dias renovada a cada dia de uso (permanece conectado até “Sair”).
- **Login:** nova cena pixel art de fundo, cartão com estandarte e moldura dourada, alertas com ícone; mensagem amigável para manutenção do servidor (503).
- **Validação:** 68 testes, build, varredura de segredos e E2E desktop + mobile aprovados.
