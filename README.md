# Concurso Legacy

> **Cada estudo constrói seu legado.**

Plataforma web gamificada de preparação para concursos públicos brasileiros, com identidade visual de RPG medieval retrô de 16 bits. Transforma editais em cursos preparatórios personalizados com apoio da Gemini API.

**Versão atual: 0.2 — Academia do Reino** (edital → cursos, aulas completas, avaliações corrigidas, simulados, revisões e gamificação por atividades reais). Entregas anteriores: [`docs/entregas/`](docs/entregas/).

![Tour pelo Concurso Legacy](docs/media/tour.gif)

| Central da Jornada                                              | Academia Legacy                                            | Plano de Aula                                               |
| --------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| ![Central](docs/media/screens/desktop-01-central.png)           | ![Academia](docs/media/screens/desktop-13-academia.png)    | ![Plano](docs/media/screens/desktop-16-plano-de-aula.png)   |
| **Aula**                                                        | **Avaliação (Arena)**                                      | **Resultado comentado**                                     |
| ![Aula](docs/media/screens/desktop-17-aula.png)                 | ![Avaliação](docs/media/screens/desktop-19-avaliacao.png)  | ![Resultado](docs/media/screens/desktop-20-resultado.png)   |
| **Forja do Conhecimento**                                       | **Meu Dia**                                                | **Inteligência de Bancas**                                  |
| ![Forja](docs/media/screens/desktop-14-forja.png)               | ![Meu Dia](docs/media/screens/desktop-24-meu-dia.png)      | ![Bancas](docs/media/screens/desktop-28-bancas.png)         |
| **Arquivo Real**                                                | **Mapa da Jornada**                                        | **Conquistas**                                              |
| ![Arquivo Real](docs/media/screens/desktop-07-arquivo-real.png) | ![Mapa](docs/media/screens/desktop-08-mapa-da-jornada.png) | ![Conquistas](docs/media/screens/desktop-26-conquistas.png) |

Outras telas em [`docs/media/screens/`](docs/media/screens/): disciplina e módulos, Arena, Simulados, Bestiário de Erros, Revisões, Missões, Biblioteca, Observatório, Árvore de Habilidades, Planejador, Oráculo e versões para celular.

> Imagens geradas automaticamente por `npm run docs:capture` com dados fictícios de demonstração.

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
| IA             | Gemini API (somente servidor) — Oráculo IA                      | Confirmada                              |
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

## Arquivo Real — importar e ler editais

Em **Arquivo Real** (`/app/editais`) você envia o PDF do edital (até 30 MB) ou cola o link oficial. O PDF sobe em partes de 2 MB (limite de corpo da Vercel), é montado no servidor e enviado à File API do Gemini; o **Escriba** (prompt `escriba-v1`) devolve um JSON validado com banca, órgão, cargos, datas, etapas, pesos e o conteúdo programático, cada campo com página e trecho de origem.

- Pergunta se o edital é **vigente** ou **anterior** (ex.: INSS, BB sem edital aberto). Para edital anterior a data da prova é opcional e não é gravada no concurso; o restante (programa, planejamento, aulas) funciona igual.
- Etapas reais e retomáveis: envio → leitura → **conferência humana** (você corrige matérias, tópicos e metadados) → aprovação. Cancelar, reprocessar e excluir estão disponíveis.
- Links passam por proteção contra SSRF (somente HTTPS público, sem IP privado, redirecionamentos verificados, assinatura `%PDF`).
- Ao aprovar, o programa alimenta **Árvore de Habilidades**, **Planejador**, **Mapa da Jornada**, **Observatório** e o contexto do **Oráculo**.
- Requer a migração `0006_arquivo_real` (`npm run db:migrate`) e uma chave Gemini válida.

## Academia, Arena e Revisões (v0.2)

Fluxo real a partir do edital aprovado (Gemini só no servidor, prompts versionados, respostas validadas por Zod):

1. **Forja do Conhecimento / Academia** — o **Pedagogo** estrutura cada disciplina em módulos e aulas cobrindo todos os tópicos do edital (o sistema confere a cobertura e agrupa tópicos esquecidos em "Tópicos complementares").
2. **Plano de Aula → Aula** — ao iniciar, o **Professor** escreve a aula completa (teoria, definição, características, esquema, exemplos e contraexemplos, comparação, exercícios guiados, erros frequentes, resumo imprimível, flashcards e referências). O **Curador** busca videoaulas reais na YouTube Data API (sem chave, a aula segue sem vídeo). As 8 etapas da aula ficam salvas; nada é bloqueado.
3. **Arena** — o **Examinador** cria 10 questões inéditas por aula (alternativas embaralhadas no servidor). Gabarito protegido até a entrega, prazo controlado pelo servidor, correção determinística e comentada. O Oráculo fica em silêncio durante avaliações e simulados.
4. **Simulados** — montados do seu banco de questões, proporcionais às questões de cada disciplina no edital, com tempo e penalidade configuráveis (sugeridos pelas regras do edital).
5. **Bestiário de Erros e Revisões** — questões erradas viram monstros até serem acertadas; flashcards com revisão espaçada (SM-2 simplificado). Descanso não é penalizado.
6. **Gamificação** — XP, moedas e cristais (virtuais, sem valor real) só por eventos reais e idempotentes (`progress_events`); missões diárias com resgate único; 12 conquistas com progresso transparente; Árvore de Habilidades por tópico (aula concluída → ≥70% na avaliação → flashcards revisados).
7. **Inteligência de Bancas** — o **Explorador** pesquisa a banca com a busca do Google (grounding); fontes e consultas ficam registradas e provas anteriores só aparecem com link de domínio efetivamente consultado. A incidência por disciplina vem do edital (dado oficial).

Requer a migração `0007_academia` (`npm run db:migrate`). Limites de custo por usuário: estruturação 60/dia, aulas 80/dia, avaliações/treinos 80/dia, pesquisa de banca 10/dia.

## Mapa de Incidência, níveis de aula e modelos por papel (v0.3)

1. **Provas Anteriores** (Inteligência de Bancas › Provas Anteriores) — envie o PDF de uma prova da banca (upload em partes) ou importe por link oficial (inclusive as encontradas pelo Explorador). O **Analista** (`analista-v1`) lê a prova pelo File API do Gemini e classifica cada questão em disciplina do seu edital (ou "fora do edital"), assunto e dificuldade, ignorando anuladas. O texto das questões **não é armazenado** e o PDF é apagado após a análise.
2. **Mapa de Incidência** — calculado de forma determinística no servidor: incidência por disciplina, por assunto dentro da disciplina em foco, tendência (anos recentes × antigos, exige ≥2 anos), evolução por ano, distribuição de dificuldade e insights. Filtro por período (3/5/10 anos). Sem provas analisadas, mostra a distribuição **oficial do edital**, identificada como tal. Incidência histórica não é garantia de cobrança.
3. **Aplicar ao Plano** — o Planejador (`/app/planejador?incidencia=1`) passa a pesar as disciplinas pela incidência histórica, sem ultrapassar a disponibilidade.
4. **Aulas por nível** — Básico, Intermediário ou Avançado. O nível é sugerido pelo seu acerto na disciplina (≥10 questões) ou pelo diagnóstico; o **Professor** (`professor-v2`) escreve 5–9 seções de 250–600 palavras adaptadas ao nível. Dá para reescrever a aula em outro nível (o progresso nas etapas é mantido).
5. **Leitura complementar** — artigos da Wikipédia em português via API pública e gratuita (sem chave), com atribuição CC BY-SA.
6. **Modelos por papel** (Laboratório de APIs) — um modelo para **criação de conteúdo** (Professor, Pedagogo, Examinador, Escriba, Analista, Explorador) e outro para **tutoria** (Oráculo). "Mais poderoso disponível" / "Mais rápido disponível" testam os candidatos com uma geração real e gravam o primeiro que a sua chave consegue usar. Ordem de uso: modelo do papel → modelo ativo → reserva.
7. **Central da Jornada** — "Continue sua Campanha" (próxima aula real com as 8 etapas), Mapa das Disciplinas (trilha de módulos por disciplina) e Ritmo do Herói (sequência, XP dos últimos 7 dias, revisões e monstros pendentes).

Requer a migração `0008_provas_e_niveis` (`npm run db:migrate`). Limite: 30 análises de prova por dia por usuário.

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
| `npm run docs:capture`               | Prints, GIF e vídeo do app para a documentação (`docs/media`) |
| `npm run gemini:diagnose`            | Testa a chave e os modelos Gemini e mostra o motivo de falhas |
| `npm run env:vercel`                 | Gera o `.env.vercel` (não versionado) para importar na Vercel |
| `npm run admin:create -- <email>`    | Cria a conta administradora no banco do `.env`                |
| `npm run user:password -- <email>`   | Redefine a senha de uma conta                                 |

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

## Prints e vídeos para a documentação

```bash
npx playwright install chromium ffmpeg   # uma vez (ffmpeg é necessário só para o vídeo)
npm run docs:capture
```

Sobe um servidor **isolado** (porta 5199) com banco descartável `.data/docs.db` e uma conta fictícia, percorre as telas e grava em `docs/media/`: `screens/desktop-*.png`, `screens/mobile-*.png`, `tour.gif` (usado neste README) e `tour-desktop.webm`. Não toca no seu Turso nem usa suas chaves. Também dá para rodar no GitHub: **Actions › Documentação (prints e vídeo) › Run workflow** (resultado no artefato `docs-media`).

## Gemini não responde? Diagnóstico

```bash
npm run gemini:diagnose                     # lista os modelos de texto e testa os sugeridos + o ativo
npm run gemini:diagnose -- gemini-2.5-flash # testa um modelo específico
```

Mostra, para cada modelo, se respondeu ou o motivo exato enviado pelo Google. **503 "high demand"** é sobrecarga momentânea do Google: o app repete automaticamente (até 2 vezes) e, se continuar, usa o **modelo reserva** definido em Configurações (“Usar como reserva”). Prefira um Flash-Lite ou `-latest` como ativo e outro como reserva. Causas comuns: **cota gratuita zerada** para o modelo (`RESOURCE_EXHAUSTED … limit: 0` — use um modelo Flash/Flash-Lite ou ative o faturamento no Google AI Studio), chave criada com restrição de API no Google Cloud, ou modelo que não gera texto (voz, imagem — esses já são escondidos da lista).

## GitHub

O repositório remoto é `https://github.com/ViniciusKanh/Concurso_Legacy.git`. Primeiro envio:

```bash
git status                 # deve estar limpo
git push -u origin main
```

Se o GitHub recusar com `fetch first` (o repositório remoto já tem um commit inicial, ex.: um README criado pelo site):

```bash
git fetch origin
git log --oneline origin/main   # se for só o commit inicial que você não precisa:
git push --force-with-lease -u origin main
```

Envios seguintes: `git add -A && git commit -m "mensagem" && git push`.

**Atualização com migração nova** (ex.: 0007): aplique primeiro no Turso e só depois envie, para o deploy não subir antes das tabelas:

```bash
npm run db:migrate   # usa TURSO_DATABASE_URL/TURSO_AUTH_TOKEN do seu .env
git push
```

**GitHub Actions** (`.github/workflows/`):

- **CI** — a cada push/PR na `main`: lint, tipos, testes, build, varredura de segredos e E2E (desktop e celular). O build (`dist`) fica como artefato por 7 dias. Não usa segredos reais.
- **Documentação** — manual; gera prints, GIF e vídeo (artefato `docs-media`).

O deploy não passa pelo Actions: a integração Git da Vercel publica a cada push na `main` e cria previews para PRs.

## Implantação (Vercel)

1. **Banco pronto:** `npm run db:migrate` (aplica todas as migrações no Turso).
2. **Variáveis:** `npm run env:vercel -- --origin=https://SEU-PROJETO.vercel.app` gera o arquivo `.env.vercel` (não versionado) com:
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET` (novo, só da produção), `SECRETS_ENCRYPTION_KEY` e, se informado, `APP_ORIGIN`.
   O comando também cria a `SECRETS_ENCRYPTION_KEY` no seu `.env` (se faltar) e recifra com ela as chaves salvas no painel, para que funcionem igual no PC e na Vercel. Sem `--origin`, ele pergunta; pode deixar em branco e preencher depois.
3. **Vercel:** _Add New › Project › Import_ o repositório do GitHub. O framework (Vite), o build (`npm run build`), a saída (`dist`) e a API (`api/index.ts`) já vêm do `vercel.json`. Em _Environment Variables_, use **Import .env** com o `.env.vercel` (marque Production e Preview). Node.js 22.x ou superior.
4. **Deploy** e confira `https://SEU-PROJETO.vercel.app/api/health` → `{"status":"ok","database":"ok"}`.
   Se aparecer **"configuração do servidor pendente"**, o `/api/health` lista as variáveis ausentes ou inválidas (só os nomes). Variáveis criadas ou alteradas **depois** de um deploy só valem após **Deployments › ⋯ › Redeploy**; confira também se foram marcadas para _Production_.
5. Entre com a sua conta de administrador (é o mesmo banco). Se mudar o domínio, atualize `APP_ORIGIN` e faça _Redeploy_.

Não cadastre `AUTH_DEV_EMAIL_LOG` na Vercel. Nunca versione `.env` nem `.env.vercel` (já estão no `.gitignore`).

## Documentação

A documentação de produto (00–20) vive na base de conhecimento do Projeto "Concurso Legacy". O registro de decisões atualizado está em [`docs/00_DECISOES.md`](docs/00_DECISOES.md).
