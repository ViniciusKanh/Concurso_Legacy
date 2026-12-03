# Registro de decisões

| ID   | Estado                    | Decisão                                                                                                                                                                            |
| ---- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D001 | Confirmada                | Concurso Legacy; concursos públicos brasileiros; RPG retrô 16 bits.                                                                                                                |
| D002 | Confirmada                | Gemini API como inteligência artificial operacional da plataforma.                                                                                                                 |
| D003 | Confirmada                | Vite, Turso, Vercel.                                                                                                                                                               |
| D004 | Confirmada                | Upload e leitura de edital, pesquisa histórica da banca e concurso, plano, planos de aula, aulas didáticas, vídeos YouTube e avaliações de múltipla escolha.                       |
| D005 | Proposta (em uso na v0.1) | React/TS, Tailwind, React Router, TanStack Query, Zod, Drizzle, Vercel Functions, PDF.js, Recharts, Vitest, Playwright.                                                            |
| D006 | Proposta                  | Blob privado e mecanismo durável de jobs; testar compatibilidade, limites e custos antes de escolher.                                                                              |
| D007 | Proposta                  | 80 ambientes, nomenclaturas temáticas, paleta, slogan, marca vetorial e roadmap.                                                                                                   |
| D008 | Pendente (parcial)        | Modelo Gemini, fonte de busca histórica, licenças, domínio/INPI, orçamento, política de retenção, **provedor de e-mail transacional**. Provedor de autenticação resolvido em D009. |
| D009 | **Aprovada**              | Autenticação própria mínima.                                                                                                                                                       |
| D010 | Proposta                  | Variantes da marca na UI: brasão roxo com louros (login, onboarding, sidebar); logo horizontal com espada (landing); ícone de app com espada (favicon/PWA).                        |
| D011 | **Aprovada**              | Conta do idealizador (viniciussouza742@gmail.com) é a administradora; RBAC com papel `admin` concedido apenas por comando de operador (`npm run admin:grant`).                     |
| D012 | **Aprovada**              | Credenciais (Turso, Gemini, YouTube, segredos) ficam em variáveis de ambiente; o painel admin só exibe o estado e testa conexões.                                                  |

## D009 — Autenticação própria mínima

- **Data:** 03/12/2026 · **Autor da decisão:** Vinicius (idealizador e desenvolvedor).
- **Contexto:** D008 mantinha o provedor de autenticação pendente; a Missão 01 exige auth real sem custo não aprovado.
- **Alternativas:** (a) Better Auth (biblioteca OSS); (b) auth própria mínima; (c) serviço gerenciado (Clerk/Auth0).
- **Decisão:** (b) — e-mail/senha com hash scrypt nativo do Node (N=2¹⁵, r=8, p=1, sal de 16 bytes), sessões com token opaco de 256 bits armazenado apenas como HMAC-SHA256 (pepper `AUTH_SECRET`) no Turso, cookie `HttpOnly`/`SameSite=Lax`/`Secure`, CSRF por cabeçalho obrigatório + verificação de origem, rate limit persistido, tokens de recuperação (1 h) e verificação (48 h) de uso único.
- **Consequências:** sem dependência ou custo externo; dados de usuário no Turso; maior responsabilidade de manutenção de segurança (revisão periódica, testes de regressão). Login com Google e envio de e-mails exigem decisões futuras (OAuth e provedor de e-mail).
- **Evidência:** `server/auth/*`, `server/security/*`, `tests/integration/auth.test.ts` (sessão, logout server-side, CSRF, rate limit, tokens de uso único).

## D010 — Variantes da marca (proposta)

Não existe kit vetorial da marca no projeto (os SVGs citados em `02_IDENTIDADE_VISUAL.md` não foram fornecidos). Foram usadas as imagens anexadas, com fundo removido, preservando os originais em `docs/brand/originais/`. Há três desenhos distintos: (1) brasão roxo com livro, estrela e louros; (2) emblema com espada, escudo e livro (logo horizontal e ícone); (3) crest dourado com livro e coroa/estrela visto nos protótipos de tela. Aguarda aprovação de qual será o emblema canônico e a vetorização oficial.

## D011 — Administrador e RBAC

- **Data:** 03/12/2026 · **Autor:** idealizador (Vinicius).
- **Decisão:** a conta `viniciussouza742@gmail.com` será a administradora. Coluna `users.role` (`user`/`admin`, migração `0001_papel_admin`), lida do banco a cada requisição.
- **Implementação segura:** sem autopromoção por e-mail (o envio de e-mails ainda não existe, logo o e-mail não pode ser comprovado) e sem rota HTTP de promoção; o papel é concedido por `npm run admin:grant -- <email>`, executado por quem tem acesso ao banco, com auditoria `admin.role_granted`.
- **Escopo atual:** painel `/admin` somente leitura (contagens e auditoria recente sem dados pessoais) — T80 mínimo.

## D012 — Onde configurar credenciais

- **Data:** 03/12/2026 · **Autor:** Vinicius.
- **Contexto:** necessidade de um local, acessível ao administrador, para cadastrar chave Gemini, Turso e demais integrações.
- **Decisão:** segredos não são digitados no navegador nem gravados no banco (regra de `08_BANCO_DE_DADOS`; além disso, as credenciais do Turso não podem estar dentro do próprio Turso). Local: `.env` via `npm run setup`; preview/produção: Environment Variables da Vercel. O painel `/admin › Configuração do servidor` mostra se cada variável está definida (sem valores) e testa banco e Gemini.
- **Consequência:** alterar uma chave exige reiniciar o servidor local ou novo deploy na Vercel.
