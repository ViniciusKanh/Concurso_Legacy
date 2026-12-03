# Concurso Legacy

> **Cada estudo constrói seu legado.**

Plataforma web gamificada de preparação para concursos públicos brasileiros, com identidade visual de RPG medieval retrô de 16 bits. Transforma editais em cursos preparatórios personalizados com apoio da Gemini API.

**Versão atual: 0.1 — Fundação do Reino** (base técnica, autenticação, perfil, onboarding, layout e Central da Jornada). Ver [`docs/entregas/01_FUNDACAO_DO_REINO.md`](docs/entregas/01_FUNDACAO_DO_REINO.md).

## Stack

| Camada         | Tecnologia                                                      | Estado                                  |
| -------------- | --------------------------------------------------------------- | --------------------------------------- |
| Build/frontend | Vite 8 + React 19 + TypeScript 6                                | Confirmada (Vite) / proposta (React/TS) |
| Estilo         | Tailwind CSS 4 + molduras 9-slice em SVG pixelado               | Proposta                                |
| Rotas / dados  | React Router 8, TanStack Query 5                                | Proposta                                |
| Validação      | Zod 4 (contratos em `shared/`, usados no cliente e no servidor) | Proposta                                |
| Banco          | Turso (libSQL) via `@libsql/client` + Drizzle ORM               | Confirmada                              |
| API            | Vercel Function única (`api/index.ts`, assinatura Web `fetch`)  | Confirmada (Vercel)                     |
| Autenticação   | Própria mínima: scrypt + sessões opacas no Turso (decisão D009) | Aprovada                                |
| IA             | Gemini API (somente servidor)                                   | Confirmada — ainda não usada na v0.1    |
| Testes         | Vitest (unidade + integração com libSQL real), Playwright (E2E) | Proposta                                |

## Executar localmente

Requisitos: Node.js ≥ 22.12.

```bash
npm install
cp .env.example .env
# gere o segredo do servidor e cole em AUTH_SECRET:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
npm run dev            # http://localhost:5173 (frontend + API no mesmo servidor)
```

Se o `.env` apontar para o Turso, rode `npm run db:migrate` antes do `npm run dev` (o servidor avisa quando faltar migração). Sem `TURSO_DATABASE_URL`, o desenvolvimento usa um banco libSQL local em `.data/dev.db` (mesmo motor do Turso), migrado automaticamente na primeira chamada à API. Com `AUTH_DEV_EMAIL_LOG=true`, links de verificação e recuperação de senha aparecem no terminal (nenhum provedor de e-mail configurado ainda).

> No Windows, se `node_modules` tiver sido instalado em outro sistema, execute `npm ci` novamente (o cliente libSQL usa binário nativo por plataforma).

## Configurar chaves (Turso, Gemini, YouTube)

```bash
npm run setup      # assistente: pergunta cada chave, oculta a digitação e grava o .env
npm run db:migrate # se informou o Turso: cria as tabelas no banco remoto
```

Depois de reiniciar o `npm run dev`, confira em **Painel Administrativo › Configurações** se cada variável aparece como configurada e use **Testar conexão**. Os valores nunca são exibidos. Em preview/produção, cadastre as variáveis do servidor em Vercel › Project › Settings › Environment Variables.

**Gemini e YouTube direto no painel (D013):** em **Painel Administrativo › Configurações**, use **Cadastrar/Substituir chave**. A chave é cifrada (AES-256-GCM) e guardada no banco do ambiente; o navegador só vê os 4 últimos caracteres. O valor do painel tem prioridade sobre o `.env`. Turso, `AUTH_SECRET` e `SECRETS_ENCRYPTION_KEY` continuam obrigatoriamente no ambiente. Defina `SECRETS_ENCRYPTION_KEY` (32 bytes em base64) para poder trocar o `AUTH_SECRET` sem perder as chaves cadastradas.

## Laboratório de APIs (admin)

Em **Painel Administrativo › Laboratório de APIs**:

- **Gemini:** "Carregar modelos da conta" lista, direto da API, os modelos que a sua chave pode usar com `generateContent`. "Usar este" valida o modelo e o grava como **modelo ativo** no banco do ambiente atual (prioridade sobre `GEMINI_MODEL`). Em produção, faça a escolha no painel de produção. Há um prompt de teste que mostra resposta, tokens (entrada, saída, raciocínio) e latência.
- **YouTube:** busca real de videoaulas (pt-BR), com duração, permissão de incorporação e pré-visualização no player oficial (`youtube-nocookie.com`).
- Cada chamada fica registrada na tabela `ai_usage` (sem prompts nem chaves) e há limite de 10 testes a cada 10 minutos por administrador.

## Gemini: escolher o modelo e testar

Em **Painel Administrativo › Configuração do servidor › Inteligência artificial**:

1. Cadastre a chave da Gemini.
2. **Carregar modelos da API** — a lista vem da própria Gemini, só com os modelos que a sua chave pode usar para gerar conteúdo.
3. Selecione um modelo e use **Testar este modelo** (faz uma geração mínima real, poucos tokens) e **Usar este modelo** para ativá-lo. O Oráculo passa a usar o modelo ativo imediatamente.

Sem modelo escolhido, **Testar conexão** valida a chave listando os modelos. A escolha vale para o ambiente atual (local, preview ou produção).

## Oráculo IA

Chat de tutoria em **/app/oraculo**, com a Gemini chamada somente no servidor. Requer a chave Gemini (painel ou `.env`) e um **modelo ativo** escolhido no Laboratório de APIs; sem isso, a tela mostra que o Oráculo está "adormecido". As conversas ficam no banco (migração `0005`), podem ser apagadas pelo usuário e entram na exportação/exclusão de conta. Limites: 6 mensagens por minuto e 100 por dia por usuário.

## Meu Herói (perfil, foto e avatar)

- **Forja do Herói:** avatar em pixel art por camadas — pele, cabelo (7 estilos, 7 cores), olhos, traje (cavaleiro, mago, guardião, erudito) com cores primária/secundária, capa, acessório e item; botões Aleatório e Padrão.
- **Retrato:** envio de foto (PNG, JPEG ou WebP) com **ajuste de enquadramento** — arrastar (mouse/toque/setas), zoom (controle, roda do mouse, + e −), grade de terços e prévia nos tamanhos usados no jogo. A foto é recortada em quadrado 384×384 no navegador (sem metadados de localização), até 400 KB, servida só ao dono. É possível escolher se o jogo exibe o avatar ou a foto.
- **Sobre mim:** nome completo, bio, cidade/UF, ocupação e formação, editáveis em Configurações › Perfil.

## Identidade visual da moldura

Cenas em pixel art originais geradas por `python3 scripts/art/scenes.py` (paisagem ao entardecer e biblioteca do reino no cabeçalho, pedra da sidebar, muralha de fundo, estandartes e pergaminho), exibidas em escala inteira sem suavização. O herói do jogador é sobreposto à cena; telas de estudo (Oráculo, Academia, Biblioteca) usam a biblioteca.

## Primeiro acesso e administrador

1. Com `npm run dev` rodando, crie sua conta em http://localhost:5173/cadastro.
2. Em outro terminal, promova a conta a administrador:

   ```bash
   npm run admin:grant -- viniciussouza742@gmail.com
   ```

3. Saia e entre novamente (ou recarregue): o item **Painel Administrativo** (`/admin`) aparece em "Sistema".

Por segurança, não existe promoção automática por e-mail nem rota HTTP para isso — enquanto o envio de e-mails não estiver configurado, qualquer pessoa poderia se cadastrar com o seu endereço. A promoção exige acesso ao banco (`--revoke` remove o papel). Em preview/produção, rode o mesmo comando com as variáveis do Turso daquele ambiente.

## Scripts

| Script                               | Função                                                        |
| ------------------------------------ | ------------------------------------------------------------- |
| `npm run dev`                        | Servidor de desenvolvimento (SPA + API)                       |
| `npm run build`                      | Typecheck + build de produção                                 |
| `npm run typecheck` / `npm run lint` | Verificações estáticas                                        |
| `npm test`                           | Testes unitários e de integração (Vitest)                     |
| `npm run test:e2e`                   | E2E Playwright (`PW_CHROME_PATH` opcional)                    |
| `npm run db:generate`                | Gera migração SQL a partir de `server/db/schema.ts`           |
| `npm run db:migrate`                 | Aplica migrações no banco de `TURSO_DATABASE_URL`             |
| `npm run check:secrets`              | Confere que nenhum segredo/código de servidor está em `dist/` |
| `npm run verify`                     | lint + typecheck + testes + build + verificação de segredos   |
| `npm run assets:frames`              | Regenera as molduras pixeladas (SVG)                          |

## Estrutura

```
api/            Vercel Function (adaptador HTTP fino)
server/         auth, db (schema/migrações), http (roteador, CSRF, cookies), security, services
shared/         contratos Zod, tipos da API e regras de domínio (sem código de servidor)
src/            app (rotas), components (ui, layout, pixel, brand), features, lib, styles, assets
drizzle/        migrações SQL versionadas
tests/          unit, integration (banco real), e2e (Playwright)
docs/           decisões, entregas, assets, screenshots, originais da marca
prototypes/     protótipos de referência (WebP) — composição, não UI
```

## Segurança (resumo)

- Segredos apenas em variáveis de servidor; nunca `VITE_*`. `npm run check:secrets` valida o bundle.
- Senhas com scrypt (N=2¹⁵, r=8, p=1) e sal aleatório; tokens de sessão/recuperação guardados somente como HMAC-SHA256.
- Cookie `HttpOnly`, `SameSite=Lax`, `Secure` em HTTPS/preview/produção; CSRF por cabeçalho obrigatório + verificação de origem.
- `user_id` sempre derivado da sessão; recursos filhos verificados pelo dono do recurso pai (anti-IDOR).
- Rate limit persistido no banco (login, cadastro, recuperação, exclusão de conta).
- Erros sem stack trace, com `requestId`; auditoria sem dados sensíveis.

## Implantação (Vercel)

Ver seção "Configuração Vercel" no relatório de entrega. Deploy de preview e produção **ainda não executados** — exigem autorização e credenciais (Vercel e Turso).

## Documentação

A documentação de produto (00–20) vive na base de conhecimento do Projeto "Concurso Legacy". O registro de decisões atualizado está em [`docs/00_DECISOES.md`](docs/00_DECISOES.md).
