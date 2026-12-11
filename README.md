<div align="center">

<img src="src/assets/brand/logo-horizontal.webp" alt="Concurso Legacy" width="460" />

### Cada estudo constrói seu legado.

Plataforma web **gratuita** e gamificada de preparação para concursos públicos brasileiros, com visual de **RPG medieval de 16 bits**.
Você envia o edital — a IA monta o curso, as aulas, as questões, os simulados e o plano de estudos, e o seu herói evolui com estudo real.

![versão](https://img.shields.io/badge/vers%C3%A3o-0.10.0-E9B95E?style=flat-square)
![Vite](https://img.shields.io/badge/Vite-8-75A9DF?style=flat-square)
![React](https://img.shields.io/badge/React-19-75A9DF?style=flat-square)
![Turso](https://img.shields.io/badge/Turso-libSQL-65B987?style=flat-square)
![Gemini](https://img.shields.io/badge/Gemini-API-A48CD9?style=flat-square)
![Vercel](https://img.shields.io/badge/deploy-Vercel-171A2C?style=flat-square)

**[concursolegacy.vercel.app](https://concursolegacy.vercel.app)** · [FAQ](https://concursolegacy.vercel.app/faq) · [Status](https://concursolegacy.vercel.app/status) · [Privacidade](https://concursolegacy.vercel.app/privacidade)

</div>

![Tour pelo Concurso Legacy](docs/media/tour.gif)

---

## Sumário

1. [O que é](#o-que-é)
2. [Galeria](#galeria)
3. [Funcionalidades](#funcionalidades)
4. [Como a IA trabalha](#como-a-ia-trabalha)
5. [Arquitetura](#arquitetura)
6. [Começando (desenvolvimento local)](#começando-desenvolvimento-local)
7. [Painel Admin: configurar a plataforma](#painel-admin-configurar-a-plataforma)
8. [Banco de dados, migrações e backup](#banco-de-dados-migrações-e-backup)
9. [Testes e qualidade](#testes-e-qualidade)
10. [Implantação (Vercel)](#implantação-vercel)
11. [Segurança, privacidade e LGPD](#segurança-privacidade-e-lgpd)
12. [Operação e monitoramento](#operação-e-monitoramento)
13. [Diagnóstico de problemas](#diagnóstico-de-problemas)
14. [Scripts](#scripts)
15. [Histórico de versões e documentação](#histórico-de-versões-e-documentação)

---

## O que é

O Concurso Legacy transforma um **edital de concurso** em uma **preparação completa e personalizada**:

```
Edital (PDF ou link) → leitura com IA → conferência humana → curso por disciplina → módulos → planos de aula
→ aulas no seu nível → avaliações corrigidas → revisões espaçadas → simulados → plano de estudos adaptativo
```

- **Gratuito para estudar:** cada estudante usa a **própria chave gratuita da Gemini** (Google AI Studio). Nada de assinatura.
- **Fundamentado em fontes:** o edital vigente prevalece; incidência histórica vem de provas reais analisadas; questões oficiais usam o **gabarito oficial**.
- **Jogo de verdade, progresso de verdade:** XP, níveis, missões, conquistas e mapa da jornada só avançam com atividades reais — e descanso nunca é punido.
- **Público:** maiores de 18 anos (exigência dos termos da Gemini API).

## Galeria

| Central da Jornada                                                       | Mapa de Incidência                                                   | Aula (por nível)                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![Central](docs/media/screens/desktop-01-central.png)                    | ![Incidência](docs/media/screens/desktop-29-mapa-de-incidencia.png)  | ![Aula](docs/media/screens/desktop-17-aula.png)                  |
| **Avaliação (Arena)**                                                    | **Resultado comentado**                                              | **Planejador (plano versionado)**                                |
| ![Avaliação](docs/media/screens/desktop-19-avaliacao.png)                | ![Resultado](docs/media/screens/desktop-20-resultado.png)            | ![Planejador](docs/media/screens/desktop-10-planejador.png)      |
| **Academia Legacy**                                                      | **Provas Anteriores**                                                | **Minhas chaves de IA**                                          |
| ![Academia](docs/media/screens/desktop-13-academia.png)                  | ![Provas](docs/media/screens/desktop-30-provas-anteriores.png)       | ![Chaves](docs/media/screens/desktop-31-minhas-chaves-de-ia.png) |
| **Painel Admin — Plataforma**                                            | **Painel Admin — Relatos**                                           | **Arquivo Real**                                                 |
| ![Plataforma](docs/media/screens/desktop-32-admin-plataforma.png)        | ![Relatos](docs/media/screens/desktop-33-admin-relatos.png)          | ![Arquivo Real](docs/media/screens/desktop-07-arquivo-real.png)  |
| **Central de Atendimento**                                               | **Central de Operações (equipe)**                                    | **Meu Dia**                                                      |
| ![Atendimento](docs/media/screens/desktop-37-central-de-atendimento.png) | ![Operações](docs/media/screens/desktop-40-central-de-operacoes.png) | ![Meu Dia](docs/media/screens/desktop-24-meu-dia.png)            |
| **Missões**                                                              | **Atlas dos Concursos**                                              | **Base de Conhecimento**                                         |
| ![Missões](docs/media/screens/desktop-25-missoes.png)                    | ![Atlas](docs/media/screens/desktop-04-meus-concursos.png)           | ![Base](docs/media/screens/desktop-39-base-de-conhecimento.png)  |

Mais telas (celular inclusive) em [`docs/media/screens/`](docs/media/screens/). Protótipo da Central: [`docs/prototipos/central-da-jornada.png`](docs/prototipos/central-da-jornada.png).
Todas as imagens são geradas por `npm run docs:capture` com **dados fictícios**.

## Funcionalidades

<details open>
<summary><b>🏰 Jornada</b> — Central, Meu Dia, Mapa da Jornada, Missões</summary>

- **Central da Jornada:** base de comando com **Concurso Ativo**, progresso do curso, cobertura, acerto e horas, **Sequência de Estudos**, Meu Dia, Missões de Hoje, **Próximo Marco**, busca no Atlas, Arquivo Real, **Calendário do Concurso** (D-xx), desempenho por disciplina, evolução semanal, **atividades recentes** e atalhos.
- **Meu Dia:** navegue entre os dias; **agenda com horários** (a partir do seu horário de início), bloco "agora" em destaque, resumo do dia (meta, realizado, restante, sessões), foco, próximos compromissos e missões.
- **Missões:** **diárias, semanais e especiais**, **baú da semana** e sequência de missões — tudo por estudo real e com resgate idempotente.
- **Mapa da Jornada, Árvore de Habilidades e Conquistas:** progresso por tópico e recompensas idempotentes.
- **Aparência:** escolha entre **Reino Legacy** (pixel art medieval) e **Investigação Clássica** (arquivo investigativo vintage), com alto contraste, densidade, fonte legível, tamanho do texto, texturas, animações e movimento reduzido — salvo na sua conta, com prévia antes de aplicar.

</details>

<details>
<summary><b>📜 Arquivo Real</b> — editais</summary>

- Envio do PDF (até 30 MB, em partes de 2 MB) ou **link oficial** (com proteção SSRF).
- Pergunta se o edital é **vigente** ou **anterior** (para estudar enquanto o novo não sai).
- O **Escriba** extrai banca, órgão, cargos, datas, etapas, pesos e conteúdo programático — cada campo com **página e trecho de origem**.
- **Conferência humana** obrigatória antes de aprovar; leitura retomável, cancelável e reprocessável.
- O PDF é apagado após o prazo de retenção (padrão 90 dias); os dados aprovados continuam.
- Painel com indicadores, **etapas Upload → Curso**, versões e retificações por cargo, extrações, fontes e citações e resumo do conteúdo programático.

</details>

<details>
<summary><b>🏛️ Atlas dos Concursos</b> — radar, comparador e calendário</summary>

- Concurso ativo com resumo extraído do edital (inscrições, prova, vagas, remuneração), **comparativo peso no edital × seu acerto** (radar), incidência, seus outros concursos, comparador lado a lado e calendário.

</details>

<details>
<summary><b>🎧 Central de Atendimento</b> — suporte, SLA e Base de Conhecimento</summary>

- Abra chamados (categoria e prioridade), converse com a equipe, avalie o atendimento (CSAT) e consulte a **Base de Conhecimento**.
- Indicadores de volume, categorias, **SLA por prioridade** (1ª resposta: alta 4 h, média 12 h, baixa 24 h), tempo médio e satisfação.
- **Central de Operações** (administradores): fila com "atender próximo", desempenho por atendente, alertas de SLA, relatórios de 7/30/90 dias, notas internas e edição da Base.

</details>

<details>
<summary><b>🔮 Inteligência de Bancas</b> — pesquisa, provas anteriores, incidência</summary>

- **Explorador:** pesquisa a banca com a busca do Google (fontes registradas; nada é inventado).
- **Provas Anteriores:** o **Analista** classifica cada questão por disciplina, assunto e dificuldade.
- **Importar questões oficiais (opcional):** as questões da prova entram no seu **banco pessoal** com o **gabarito oficial que você informa** (ex.: `1-A 2-C 3-E 4-X`); anuladas, sem gabarito, dependentes de imagem ou fora do edital são ignoradas e listadas.
- **Mapa de Incidência:** cálculo determinístico por disciplina e assunto, tendência, evolução anual e dificuldade. Sem provas, mostra a distribuição oficial do edital — identificada como tal.

</details>

<details>
<summary><b>🗓️ Planejador</b> — plano aprovado, versionado e adaptativo</summary>

- Três critérios: **Edital** (questões × peso), **Edital + incidência** e **Adaptativo** (incidência + seu acerto por disciplina + avanço no curso).
- Cada disciplina mostra **por que** recebeu aquele tempo.
- **Aprovar** cria uma nova versão; a anterior é arquivada (histórico completo). **Replanejar** mostra a comparação atual × proposta antes de aprovar.
- Nunca ultrapassa a disponibilidade; se ela mudar, o plano avisa e reaplica as fatias.

</details>

<details>
<summary><b>📚 Academia</b> — cursos, planos de aula e aulas</summary>

- **Pedagogo** estrutura cada disciplina em módulos e aulas cobrindo **todos** os tópicos do edital (o sistema confere a cobertura).
- **Professor** escreve a aula no seu **nível** (Básico, Intermediário, Avançado — sugerido pelo seu acerto): teoria, definições, exemplos e contraexemplos, comparações, exercícios guiados, erros frequentes, resumo, flashcards e referências.
- **Curador** busca videoaulas reais no YouTube; **leitura complementar** da Wikipédia (CC BY-SA). A aula funciona sem vídeo.
- **Aulas com técnicas de aprendizagem:** desafio inicial, checkpoint de recuperação ao fim de cada seção, exemplos resolvidos, técnica Feynman, mnemônicos e conexões entre assuntos.
- **Estúdio da aula:** infográfico, mapa mental, baralho de flashcards, Feynman e mnemônicos. Aulas antigas ganham o Estúdio a partir do texto já salvo, sem reescrever.
- **Estúdio do curso e do concurso:** infográfico e mapa mental montados com os dados reais (módulos, aulas, tópicos, pesos e progresso), sem IA.
- **Nada se perde:** toda aula gerada fica em **Versões salvas** e pode ser restaurada sem custo; se você sair durante a geração, ela continua no servidor e a tela se atualiza ao voltar.
- **Vários concursos:** escolha o **concurso em estudo** no menu lateral; disciplinas em comum (ex.: Português) podem **reaproveitar** o curso de outro concurso sem gastar tokens.
- Botão **Reportar erro** em toda aula.

</details>

<details>
<summary><b>⚔️ Arena</b> — avaliações, treinos, simulados</summary>

- 10 questões por aula, **gabarito protegido no servidor**, prazo controlado pelo servidor, **correção determinística** e comentada.
- Origem sempre identificada: **inédita (IA)**, **adaptada** ou **oficial** (com a prova de referência).
- **Reportar erro** em cada questão: o **Revisor** (IA) confere na hora; erro confirmado → a questão sai das próximas avaliações e vai para a fila do administrador.
- Simulados proporcionais ao edital, com tempo e penalidade.

</details>

<details>
<summary><b>🧙 Revisões, Bestiário e Oráculo</b></summary>

- **Bestiário de Erros:** questões erradas viram monstros até serem vencidas.
- **Revisões:** flashcards com repetição espaçada.
- **Oráculo (Mentor):** tutor com o contexto do seu edital — **silencioso durante avaliações**.

</details>

<details>
<summary><b>🛡️ Administração</b></summary>

- **Plataforma e uso da IA:** uso de hoje e dos últimos 14 dias, por operação e por estudante; **tetos diários** (global, por estudante e de buscas no YouTube); interruptor da IA; **modo manutenção** e comunicado; **e-mail Gmail**; **dados do controlador (LGPD)**; **retenção** e limpeza; **CAPTCHA** (Turnstile).
- **Relatos de erro:** fila com o parecer do Revisor — corrigir gabarito, reativar ou rejeitar.
- **Monitoramento:** erros do servidor e do navegador agrupados, com alerta por e-mail.
- **Configuração do servidor** e **Laboratório de APIs** (modelos Gemini por papel, testes, YouTube).

</details>

## Como a IA trabalha

Toda chamada à Gemini acontece **no servidor**, com prompts versionados, saída JSON validada por **Zod**, retentativas limitadas, modelo reserva e registro de consumo (`ai_usage`, sem o conteúdo).

| Papel            | Faz                                       | Prompt                                |
| ---------------- | ----------------------------------------- | ------------------------------------- |
| Escriba          | Lê o edital (PDF via File API)            | `escriba-v1`                          |
| Explorador       | Pesquisa a banca (busca do Google)        | `explorador-v1`                       |
| Analista         | Classifica / transcreve provas anteriores | `analista-v1` · `analista-importa-v1` |
| Pedagogo         | Estrutura o curso                         | `pedagogo-v1`                         |
| Professor        | Escreve a aula no nível do estudante      | `professor-v2`                        |
| Curador          | Seleciona videoaulas (YouTube Data API)   | —                                     |
| Examinador       | Cria as questões                          | `examinador-v1`                       |
| Revisor          | Confere questões reportadas               | `revisor-v1`                          |
| Mentor (Oráculo) | Tutoria                                   | `mentor-v2`                           |

- **Chave de cada estudante (D019):** o estudante cadastra a própria chave em _Configurações › Minhas chaves de IA_; ela é testada, cifrada (AES-256-GCM) e nunca volta ao navegador. Só administradores podem usar a chave da plataforma.
- **Modelos por papel:** um modelo para **conteúdo** e outro para **tutoria**, escolhidos no Laboratório de APIs (“Mais poderoso disponível” testa e grava o primeiro que funciona). Ordem: papel → ativo → reserva.
- **Barreiras antes de cada geração:** idade (18+), e-mail confirmado, chave própria, IA ligada, tetos diários. A mensagem de erro diz exatamente o que fazer.

## Arquitetura

```mermaid
flowchart LR
  U[Estudante<br/>navegador] -->|HTTPS · cookie de sessão| V[Vercel<br/>SPA Vite + React]
  V -->|/api/*| F[Função única<br/>api/index.ts]
  F --> R[Roteador<br/>CSRF · sessão · RBAC · manutenção]
  R --> S[Serviços de domínio<br/>editais · academia · arena · planos · relatos]
  S --> DB[(Turso / libSQL)]
  S -->|chave do estudante| G[Gemini API]
  S --> Y[YouTube Data API]
  S --> W[Wikipédia]
  S --> M[Gmail SMTP]
  C[Vercel Cron diário] -->|/api/cron/daily| R
```

Monólito modular: um único deploy, uma função serverless, domínio separado em serviços.

```
api/            Vercel Function (adaptador HTTP fino)
server/
  ai/           cliente Gemini, prompts versionados (Escriba, Professor, Examinador, Revisor…)
  auth/         cadastro, sessão, senhas (scrypt), e-mail (Gmail SMTP)
  db/           schema Drizzle, migrações, cliente libSQL
  http/         roteador, respostas, CSRF, cookies
  research/     YouTube, Wikipédia, download seguro de PDF (anti-SSRF)
  security/     cifra de segredos, rate limit, tokens
  services/     regras de negócio (acesso à IA, planos, relatos, monitoramento, retenção…)
shared/         contratos Zod, tipos da API e regras de domínio (usados no cliente e no servidor)
src/            app (rotas), components (ui, layout, pixel), features (uma pasta por área), lib, styles, assets
drizzle/        migrações SQL versionadas (0000 → 0011)
tests/          unit · integration (banco real) · e2e · flows (fluxos críticos + axe) · docs (capturas)
docs/           decisões, entregas, mídia, protótipos
scripts/        setup, migração, admin, backup/restauração, capturas, diagnóstico
```

**Stack:** Vite 8 · React 19 · TypeScript 6 · Tailwind CSS 4 · React Router 8 · TanStack Query 5 · Zod 4 · Drizzle ORM · Turso (libSQL) · Vercel Functions · Gemini API · YouTube Data API · Nodemailer (Gmail) · Vitest · Playwright · axe-core.

## Começando (desenvolvimento local)

Requisitos: **Node.js ≥ 22.12**.

```bash
npm install
npm run setup          # assistente: cria o .env (Turso opcional, AUTH_SECRET, chaves)
npm run db:migrate     # só se o .env apontar para o Turso
npm run dev            # http://localhost:5173 (frontend + API no mesmo servidor)
```

- Sem `TURSO_DATABASE_URL`, o desenvolvimento usa um banco libSQL local (`.data/dev.db`), migrado automaticamente.
- Com `AUTH_DEV_EMAIL_LOG=true` e sem Gmail configurado, os links de confirmação e de senha aparecem no terminal.
- No Windows, se `node_modules` veio de outro sistema, rode `npm ci` (o cliente libSQL tem binário nativo).

**Administrador** (não existe promoção por HTTP, de propósito):

```bash
npm run admin:create -- seu-email@gmail.com   # cria a conta admin no banco do .env (pede nome, nascimento e senha)
npm run admin:grant  -- seu-email@gmail.com   # ou promove uma conta já existente (--revoke remove)
```

Contas criadas antes do controle de idade informam a data de nascimento no próximo acesso.

## Painel Admin: configurar a plataforma

Tudo abaixo fica em **Painel Admin › Plataforma e uso da IA** (`/admin?aba=plataforma`) e vale para o ambiente atual (local, preview ou produção).

### 1. E-mail pelo Gmail (confirmação de conta e redefinição de senha)

1. Ative a **verificação em duas etapas** na Conta Google.
2. Crie uma **senha de app** em [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (nome: “Concurso Legacy”).
3. No painel, informe o **endereço Gmail** e salve; cole a **senha de app** (16 letras — os espaços são removidos) em “Cadastrar chave”.
4. Clique em **Enviar e-mail de teste para mim**.

A senha de app fica cifrada no banco. Com o envio configurado, **a confirmação de e-mail passa a ser exigida para usar a IA**. O Gmail envia até ~500 mensagens por dia.

### 2. Dados do controlador (LGPD)

Nome, CPF/CNPJ, e-mail de contato e cidade aparecem na [Política de Privacidade](https://concursolegacy.vercel.app/privacidade). Ficam **no banco, nunca no código** (o repositório é público). O documento é exibido **mascarado** por padrão (`CPF 123.•••.•••-01`); você pode escolher “completo” ou “não exibir”. O e-mail de contato também recebe os alertas de erro.

### 3. Uso da IA

- **Teto diário global** (padrão 3.000 chamadas), **por estudante** (padrão 150) e **buscas no YouTube** com a chave da plataforma (padrão 90). `0` = sem teto.
- Ao atingir um teto, o estudante vê uma mensagem clara (“renova à meia-noite, horário de Brasília”) e o que já foi criado continua disponível.
- **Interruptor da IA** para emergências.

### 4. Manutenção, retenção e CAPTCHA

- **Modo manutenção** com mensagem (só administradores entram; `/status` continua aberta) e **comunicado** no topo para todos.
- **Retenção:** prazo dos PDFs de editais (padrão 90 dias) e botão **Executar limpeza agora** (a limpeza automática roda todo dia pelo Vercel Cron).
- **CAPTCHA (opcional):** crie um widget no [Cloudflare Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile), informe a chave do site e cadastre a chave secreta. Sem as duas, o cadastro segue sem CAPTCHA (o rate limit por IP continua).

### 5. Chave Gemini dos estudantes

O estudante cria a chave em [aistudio.google.com/apikey](https://aistudio.google.com/apikey) e cola em _Configurações › Minhas chaves de IA_. Uma faixa no topo do app avisa enquanto faltar a chave ou a confirmação de e-mail.

## Banco de dados, migrações e backup

| Migração      | Conteúdo                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| `0000`–`0004` | Fundação, papéis, laboratório, segredos do painel, perfil e foto                                              |
| `0005`        | Oráculo                                                                                                       |
| `0006`        | Arquivo Real (editais)                                                                                        |
| `0007`        | Academia, Arena, Revisões e gamificação                                                                       |
| `0008`        | Provas anteriores, níveis de aula, leituras                                                                   |
| `0009`        | **Público:** idade, chaves por usuário, relatos, plano versionado, monitoramento, questões oficiais, retenção |
| `0010`        | Central de Atendimento (chamados, mensagens, Base de Conhecimento)                                            |
| `0011`        | Versões das aulas (`lesson_versions`), com backfill das aulas já escritas                                     |

**Sempre aplique a migração antes do push** (o deploy não migra sozinho):

```bash
npm run db:migrate
git push
```

**Backup e teste de restauração:**

```bash
npm run db:backup                                   # dump SQL do banco do .env em backups/ (fora do Git)
npm run db:restore-test -- backups/<arquivo>.sql    # restaura num banco temporário e confere tabela por tabela
```

O arquivo contém dados pessoais: guarde-o cifrado e apague cópias antigas. Além disso, o Turso mantém **recuperação para um ponto no tempo** conforme o plano contratado — confira a janela do seu plano no painel do Turso e faça um teste de restauração após cada mudança grande.

## Testes e qualidade

| Comando                | O que verifica                                                                                                                                                                                                                                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run verify`       | lint + typecheck + 100+ testes (unidade e integração com banco libSQL real) + build + varredura de segredos no bundle                                                                                                                                                                                                |
| `npm run test:e2e`     | E2E básico (cadastro, onboarding, concurso, navegação) em desktop e celular                                                                                                                                                                                                                                          |
| `npm run test:flows`   | **Fluxos críticos** com IA simulada em banco descartável: cadastro 18+ → chave Gemini → edital (upload, leitura, conferência, aprovação) → curso → aula → relato → avaliação → resultado → Revisor → plano aprovado → exclusão da conta, com **auditoria de acessibilidade (axe, WCAG 2 A/AA)** nas telas principais |
| `npm run docs:capture` | Prints, GIF e vídeo da documentação                                                                                                                                                                                                                                                                                  |

Use `PW_CHROME_PATH=/caminho/do/chrome` se não quiser baixar o Chromium do Playwright. O **CI** (GitHub Actions) roda `verify`, `test:e2e` e `test:flows` a cada push e PR, sem segredos reais.

## Implantação (Vercel)

1. **Banco:** `npm run db:migrate`.
2. **Variáveis:** `npm run env:vercel -- --origin=https://SEU-DOMINIO` gera `.env.vercel` com `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `AUTH_SECRET` (exclusivo da produção), `SECRETS_ENCRYPTION_KEY` e `APP_ORIGIN`. Acrescente:
   - `CRON_SECRET` — segredo aleatório (≥ 16 caracteres) usado pelo **Vercel Cron** para a limpeza diária (`/api/cron/daily`, 04:00 de Brasília, definido em `vercel.json`).
3. **Vercel › Import** do repositório; em _Environment Variables_ use **Import .env** (Production e Preview). Node.js 22+.
4. Confira `https://SEU-DOMINIO/api/health` e `https://SEU-DOMINIO/status`.
5. Entre como admin e configure o **Painel Admin › Plataforma** (Gmail, controlador, tetos).

**Domínio próprio:** em Vercel › Project › Settings › Domains, adicione o domínio e siga as instruções de DNS. Depois atualize `APP_ORIGIN` (e faça _Redeploy_), as URLs de `index.html` (Open Graph), `public/robots.txt` e `public/sitemap.xml`. Um e-mail de envio no domínio próprio exige um provedor com SMTP do domínio (Google Workspace, Zoho, etc.); o Gmail pessoal funciona para começar.

**Plano da Vercel:** o plano Hobby é para uso pessoal e não comercial. Enquanto a plataforma for gratuita e sem fins comerciais, ele atende; se houver cobrança, anúncios ou uso comercial, migre para o Pro.

Nunca versione `.env` nem `.env.vercel`. Não cadastre `AUTH_DEV_EMAIL_LOG` nem `AI_FAKE` na Vercel.

## Segurança, privacidade e LGPD

- **Segredos** só no servidor (nunca `VITE_*`); chaves do painel e dos estudantes cifradas com **AES-256-GCM**; `npm run check:secrets` valida o bundle.
- **Senhas** com scrypt; tokens de sessão e de e-mail guardados só como HMAC; cookie `HttpOnly` + `SameSite=Lax` + `Secure`.
- **CSRF** (cabeçalho obrigatório + origem), **CSP** restritiva, **HSTS**, `X-Frame-Options: DENY`.
- **Anti-IDOR:** todo recurso é verificado pelo dono; **anti-SSRF** no download de PDFs; **prompt injection** tratada (dados do usuário delimitados e ignorados como instrução).
- **Rate limit** persistido no banco; **tetos de IA**; **CAPTCHA** opcional.
- **Menores de 18** bloqueados (podem excluir a conta); **idade** exigida no cadastro.
- **Direitos do titular:** exportação completa (JSON) e exclusão definitiva em Configurações › Privacidade.
- **Retenção:** PDF de edital (90 dias, configurável), PDF de prova (apagado após a análise), envios abandonados (2 dias), uso de IA (400 dias), erros resolvidos (90 dias).
- Textos completos em [`/privacidade`](https://concursolegacy.vercel.app/privacidade) e [`/termos`](https://concursolegacy.vercel.app/termos) — recomenda-se revisão por profissional jurídico.

## Operação e monitoramento

- **Painel Admin › Monitoramento:** erros 5xx do servidor e falhas do navegador, agrupados por assinatura, sem dados pessoais; alerta por e-mail (no máximo 1/hora por erro).
- **Painel Admin › Relatos de erro:** conteúdo reportado pelos estudantes, com o parecer do Revisor.
- **`/status`:** página pública com servidor, banco, IA, e-mail e manutenção.
- **Logs completos:** Vercel › Project › Logs (filtre por `requestId`, que aparece nas respostas de erro).

## Diagnóstico de problemas

| Sintoma                                     | O que fazer                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `/api/health` diz “configuração pendente”   | A resposta lista as variáveis ausentes; cadastre na Vercel e faça _Redeploy_                 |
| “Banco Turso sem as migrações”              | `npm run db:migrate` e reinicie                                                              |
| E-mail de teste falha com “recusou o login” | Use **senha de app** (não a senha normal) e confira a verificação em duas etapas             |
| Gemini não responde                         | `npm run gemini:diagnose` (mostra o motivo exato por modelo: cota, plano, chave, sobrecarga) |
| Estudante sem acesso à IA                   | A mensagem diz o motivo: confirmar e-mail, cadastrar chave, teto diário ou IA desligada      |
| Questão com erro                            | O estudante usa “Reportar erro”; você corrige em Relatos de erro                             |

## Scripts

| Script                                                               | Função                                                    |
| -------------------------------------------------------------------- | --------------------------------------------------------- |
| `npm run dev`                                                        | Servidor de desenvolvimento (SPA + API)                   |
| `npm run build`                                                      | Typecheck + build de produção                             |
| `npm run verify`                                                     | lint + typecheck + testes + build + varredura de segredos |
| `npm test`                                                           | Testes unitários e de integração (Vitest)                 |
| `npm run test:e2e` / `npm run test:flows`                            | E2E básico / fluxos críticos + acessibilidade             |
| `npm run db:generate` / `npm run db:migrate`                         | Gera / aplica migrações                                   |
| `npm run db:backup` / `npm run db:restore-test -- <arquivo>`         | Backup e teste de restauração                             |
| `npm run setup` / `npm run env:vercel`                               | Assistente do `.env` / arquivo de variáveis para a Vercel |
| `npm run admin:create -- <email>` / `npm run admin:grant -- <email>` | Conta administradora                                      |
| `npm run user:password -- <email>`                                   | Redefine a senha de uma conta pelo terminal               |
| `npm run gemini:diagnose`                                            | Diagnóstico da chave e dos modelos Gemini                 |
| `npm run docs:capture`                                               | Prints, GIF e vídeo para a documentação                   |
| `npm run assets:frames`                                              | Regenera as molduras pixeladas                            |
| `npm run tokens:themes` / `npm run assets:inv-scenes`                | Regenera os tokens dos temas / as cenas do Investigação   |

## Histórico de versões e documentação

| Versão  | Entrega                                                                                                                                                                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1     | Fundação do Reino — autenticação, perfil, layout, Turso, Oráculo, Arquivo Real                                                                                                                                                                                                 |
| 0.2     | Academia do Reino — cursos, aulas, Arena, simulados, revisões, gamificação                                                                                                                                                                                                     |
| 0.3     | Mapa de Incidência, provas anteriores, aulas por nível, modelos por papel, nova Central                                                                                                                                                                                        |
| 0.4     | Pronto para o público — chave Gemini por estudante, Gmail, idade 18+, painel de uso da IA, manutenção, LGPD completa, Reportar erro + Revisor, plano versionado e adaptativo, questões oficiais, monitoramento, retenção, backup, status, FAQ, CAPTCHA, E2E + axe              |
| 0.5     | Central de Atendimento e Central de Operações (chamados, SLA, CSAT, Base de Conhecimento), missões semanais/especiais e baú, novos Meu Dia, Atlas, Arquivo Real e Central da Jornada                                                                                           |
| 0.6     | Redesign do Reino (UI Kit) — novos Planejador, Academia, Forja e Biblioteca (videoteca com aula selecionada, resumos, referências e baralhos de flashcards), tokens de cor e componentes do kit                                                                                |
| 0.7     | Dois temas de aparência — Reino Legacy e Investigação Clássica, seção Configurações › Aparência (contraste, densidade, fonte, tamanho, texturas, animações, movimento), salvos na conta, atalho no HUD                                                                         |
| **0.8** | **Vários concursos e Estúdio** — seletor do concurso em estudo, reaproveitamento de disciplinas em comum, aulas com técnicas de aprendizagem, Estúdio da aula/curso/concurso (mapa mental, infográfico, flashcards), versões salvas, tema Investigação com elementos de dossiê |

- Relatórios de entrega: [`docs/entregas/`](docs/entregas/)
- Registro de decisões: [`docs/00_DECISOES.md`](docs/00_DECISOES.md)
- Documentação de produto (00–20): base de conhecimento do projeto

---

<div align="center">
<sub>Concurso Legacy · arte em pixel original · © 2026 ViniciusKanh</sub>
</div>
