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
- **Situação:** parcialmente substituída pela D013 para as chaves Gemini e YouTube.

## D013 — Chaves de integração cadastradas pelo painel (substitui parcialmente a D012)

- **Data:** 03/12/2026 · **Autor:** Vinicius.
- **Contexto:** o administrador quer configurar e guardar as chaves na própria conta, sem editar `.env` nem refazer deploy.
- **Decisão:** `GEMINI_API_KEY` e `YOUTUBE_API_KEY` podem ser cadastradas em **Administração › Configurações** e ficam na tabela `app_secrets` (migração `0003`), cifradas com AES-256-GCM. A chave de cifra fica fora do banco: `SECRETS_ENCRYPTION_KEY` (recomendada) ou derivada de `AUTH_SECRET` via HKDF. A interface é somente escrita: o navegador nunca recebe o valor, apenas os 4 últimos caracteres e a origem (`painel` ou `env`). O valor do painel tem prioridade sobre o ambiente; remover do painel volta a usar o `.env`/Vercel.
- **Permanece no ambiente:** credenciais do Turso, `AUTH_SECRET` e `SECRETS_ENCRYPTION_KEY` — o servidor precisa delas antes de abrir o banco.
- **Consequências:** exceção explícita à regra "segredos não vão para o banco" de `08_BANCO_DE_DADOS`; trocar `AUTH_SECRET` sem `SECRETS_ENCRYPTION_KEY` torna as chaves cifradas ilegíveis (o painel sinaliza "ilegível" e pede novo cadastro). Alterações são auditadas sem o valor.

## D014 — Oráculo (Mentor) entregue antecipadamente, de forma mínima

- **Data:** 03/12/2026 · **Autor:** Vinicius (escopo "Central + Oráculo real").
- **Decisão:** o Oráculo sai da v0.7 para uma primeira versão funcional: chat com Gemini no servidor, histórico persistido (`oracle_conversations`, `oracle_messages`, migração `0005`), modelo ativo escolhido no Laboratório, contexto mínimo do candidato (nome, concurso principal, disponibilidade) tratado como dados na instrução de sistema, prompt versionado (`mentor-v1`), limites de 6 mensagens/min e 100/dia por usuário, registro em `ai_usage`, conversas incluídas em exportação e exclusão de conta.
- **Ainda não inclui:** contexto de aulas/edital (dependem de v0.2–v0.5), citação de fontes verificadas, streaming e bloqueio automático durante avaliações (não há avaliações formais ainda; a regra está na instrução de sistema e será reforçada no servidor quando a Arena existir).
- **Renderização:** respostas exibidas por um renderizador Markdown próprio que gera somente elementos React (sem `dangerouslySetInnerHTML`, sem HTML, imagens ou links clicáveis).

## D015 — Arquivo Real: upload em partes, File API do Gemini e edital vigente/anterior

- **Data:** 03/12/2026 · **Autor:** Vinicius.
- **Decisão:** PDF de até 30 MB enviado em partes de 2 MB gravadas no Turso (`edital_chunks`), montado no servidor e enviado à File API do Gemini; extração estruturada (`escriba-v1`) validada por Zod com página e trecho por campo. Execução por etapas idempotentes disparadas pelo cliente (claim atômico, expiração de 6 min), sem temporizadores falsos. Importação por link com proteção SSRF.
- **Vigente x anterior:** o usuário informa se o edital está aberto. Edital anterior é aceito para preparar a jornada; a data da prova fica opcional e só é gravada no concurso quando o edital é vigente. Planejamento, aulas e demais telas usam o programa da mesma forma.
- **Conferência humana obrigatória:** nada vira programa (`syllabus_subjects`, `syllabus_topics`) sem aprovação. Partes do PDF são apagadas após aprovação. Migração `0006`.

## D016 — Telas dos protótipos com dados reais

- **Data:** 03/12/2026 · **Autor:** Vinicius.
- **Decisão:** Mapa da Jornada, Árvore de Habilidades, Planejador, Observatório e Oráculo — Professor IA seguem a composição dos protótipos com arte pixel original gerada por `scripts/art/scenes.py`, mas exibem somente dados persistidos (programa aprovado, disponibilidade, uso do Oráculo, sequência de estudo). Sem edital aprovado, mostram estados vazios honestos. Domínio por tópico, aulas e avaliações aparecem como "ainda não disponível" até as versões correspondentes.
- **Planejador:** distribuição determinística dos tópicos pela disponibilidade semanal, sem ultrapassá-la; ainda não persiste plano aprovado (previsto para v0.4).

## D017 — Academia, Arena, Revisões e Gamificação com dados reais (v0.2)

- **Data:** 03/12/2026 · **Autor:** Vinicius ("terminar as demais telas, iguais aos protótipos").
- **Papéis de IA** (templates versionados em `server/ai/academia.ts`): Pedagogo `pedagogo-v1` (estrutura), Professor `professor-v1` (aula), Examinador `examinador-v1` (questões), Explorador `explorador-v1` (banca, com busca do Google). Cada geração é uma etapa idempotente com reserva atômica e retomada após 6 min; consumo registrado em `ai_usage` e limitado por usuário.
- **Pedagógico:** Curso = disciplina do edital aprovado; cobertura de tópicos verificada pelo sistema. Aula utilizável sem vídeo. Etapas salvas em `lesson_progress`; conteúdo nunca bloqueado por XP.
- **Avaliação:** gabarito só no servidor, alternativas embaralhadas na gravação, prazo do servidor (+15 s de tolerância), correção determinística; recompensa da avaliação de aula apenas na primeira entrega. Oráculo bloqueado (HTTP 409) durante avaliação formal aberta.
- **Gamificação:** `progress_events` com chave de idempotência gera XP (`xp_events`) e moedas/cristais (`wallet_events`, migração `0007`). Moedas e cristais são virtuais e ainda não têm uso (sem loja, sem compras reais). Conquistas avaliadas a cada evento.
- **Preservação de progresso:** nova aprovação de edital mantém disciplinas de mesmo nome (e seus cursos); disciplinas removidas têm os dados de curso apagados explicitamente (não dependemos de ON DELETE CASCADE no Turso).
- **Limitações:** questões oficiais de provas anteriores ainda não são importadas (todas as questões são "inéditas (IA)"); plano de estudos continua calculado (não há plano aprovado/versionado); tempo de estudo é estimado por etapas de aula e duração das avaliações.

## D018 — Provas anteriores, Mapa de Incidência, níveis de aula e modelos por papel (v0.3)

- **Data:** 04/12/2026 · **Autor:** Vinicius ("falta a tela de mapa de incidência… escolher o modelo mais poderoso pra criação de conteúdo e outro… aulas com texto com base no nível… melhorar o dashboard").
- **Provas anteriores:** o usuário envia ou importa (link com proteção SSRF) o PDF; o Analista `analista-v1` classifica cada questão (disciplina do edital ou "Outra", assunto, dificuldade, anulada). Por direitos autorais, só a classificação é guardada (`past_questions`); o PDF é apagado após a análise.
- **Incidência:** cálculo determinístico (denominador = questões válidas analisadas; anuladas excluídas). Tendência compara a metade mais recente dos anos com a mais antiga (±1 p.p.), só com ≥2 anos. Sem provas, a tela usa a distribuição oficial do edital e diz isso.
- **Modelos por papel:** chaves `gemini.contentModel` e `gemini.tutorModel`; cadeia papel → ativo → reserva. A ordenação "mais poderoso" é heurística por família/versão; a escolha automática só grava um modelo após uma geração real bem-sucedida.
- **Nível da aula:** `lessons.level` (básico/intermediário/avançado); sugestão por acerto na disciplina (≥10 respostas: ≥80% avançado, <50% básico) ou pela experiência do diagnóstico. Prompt `professor-v2`.
- **Fonte aberta adicional:** Wikipédia (REST API pública, sem chave, CC BY-SA) como leitura complementar; contabilizada em `ai_usage` com provider `wikipedia`.
- **Central da Jornada:** passa a destacar a progressão real (próxima aula, trilha de módulos por disciplina, XP diário e sequência). Descanso não quebra progresso.
- **Limitações:** a classificação depende da qualidade do PDF (provas escaneadas podem falhar); a Wikipédia é conteúdo enciclopédico e não substitui lei/doutrina; a ordenação de capacidade dos modelos é estimativa.

## D019 — Abertura ao público (v0.4)

- **Data:** 04/12/2026 · **Autor:** Vinicius ("o app será gratuito mas cada usuário vai ter que inserir sua chave Gemini", "uso o Gmail… só pra envio de e-mail pra validação de usuário e reset de senha", "tem que ter um controlador de idade").
- **Chave Gemini por usuário:** cada estudante cadastra a própria chave (testada e cifrada em `user_secrets`); só administradores podem usar a chave da plataforma. Toda geração passa por `resolveGeminiKey` (idade, e-mail confirmado, interruptor, tetos e chave) ANTES de reservar a etapa.
- **E-mail:** Gmail SMTP com senha de app cifrada (`GMAIL_APP_PASSWORD`) e endereço em `system_settings`. Com envio configurado (ou em produção), confirmação de e-mail é obrigatória para a IA.
- **Idade:** 18+ (termos da Gemini API). Data de nascimento no cadastro; contas antigas informam no próximo acesso; menores ficam bloqueados e podem excluir a conta.
- **Painel da plataforma:** tetos diários (global, por estudante, YouTube da plataforma), interruptor da IA, manutenção/comunicado, controlador LGPD (documento mascarado por padrão, nunca no código), retenção e CAPTCHA (Turnstile, opcional).
- **Qualidade do conteúdo:** "Reportar erro" em aulas e questões; o Revisor (`revisor-v1`) suspende a questão só com erro confirmado e confiança não baixa; o administrador corrige o gabarito, reativa ou rejeita.
- **Plano versionado (fase 0.4):** `study_plans` com versões ativa/arquivadas; modos edital, incidência e adaptativo (acerto por disciplina + avanço no curso); Meu Dia usa o plano aprovado sem ultrapassar a disponibilidade.
- **Questões oficiais:** importação opcional para o banco PRIVADO do usuário que enviou a prova, com o gabarito oficial informado por ele (determinístico); sem gabarito, anuladas, com imagem ou fora do edital não entram. Substitui a restrição de D018 apenas nesse modo, para estudo pessoal.
- **Operação:** monitoramento próprio (`error_events` + alerta por e-mail), limpeza diária por Vercel Cron (`CRON_SECRET`), backup SQL e teste de restauração por script, páginas `/status` e `/faq`, Open Graph/robots/sitemap.
- **Pendências:** revisão jurídica dos textos; domínio próprio; plano pago da Vercel se houver uso comercial.

## D020 — Central de Atendimento, Central de Operações e telas no novo protótipo (v0.5)

- **Data:** 04/12/2026 · **Autor:** Vinicius ("melhore a central de atendimento, central da jornada, meu dia e missões, central de operações… Atlas dos Concursos e Arquivo Real com base nos protótipos").
- **Atendimento real:** chamados (`support_tickets`), conversa (`support_messages`, com notas internas da equipe) e Base de Conhecimento (`kb_articles`, editável pelo administrador; semente igual à FAQ). Migração `0010_atendimento`. O usuário só vê os próprios chamados (IDOR → 404); a equipe são os administradores.
- **SLA:** metas fixas por prioridade (1ª resposta / resolução): alta 4 h / 24 h, média 12 h / 72 h, baixa 24 h / 120 h. SLA "no prazo" = respondidos dentro da meta ÷ (respondidos + vencidos sem resposta). CSAT 1–5 só depois de resolvido. Resposta do usuário reabre um chamado resolvido.
- **Indicadores para o usuário:** os próprios chamados + agregados da plataforma (volume, categorias, SLA, CSAT) sem dados de outras pessoas. "Online" da equipe = sessão ativa nos últimos 15 min (`sessions.last_seen_at`, atualizada no máximo a cada 5 min).
- **E-mails:** novo chamado avisa o contato do controlador (ou o primeiro administrador); resposta pública da equipe avisa o solicitante. Sem conteúdo sensível no assunto.
- **Missões:** além das 5 diárias, 3 semanais (5 dias de estudo, 50 questões, 3 aulas; renovam na segunda), 2 especiais únicas (aprovar um edital, concluir o primeiro simulado) e o baú da semana (5 diárias resgatadas → +300 XP, +100 moedas, +10 cristais). Tudo idempotente por chave (`mission-week:`, `mission-special:`, `chest:`).
- **Meu Dia:** navegação entre dias (±60), horário de início salvo em `preferences.studyStart`, blocos com horário e 10 min de pausa; o "realizado" vem de eventos reais (etapas, questões, revisões) e o tempo continua estimado.
- **Atlas e Arquivo Real:** só dados do usuário (sem "oportunidades" externas inventadas); versões por cargo na ordem de importação; etapas Upload → Curso a partir do estado persistido (pesquisa = relatório da banca pronto ou prova analisada; curso = alguma disciplina estruturada).
- **Limitações:** metas de SLA não são configuráveis pelo painel; anexos em chamados ainda não existem; o "tempo de estudo" segue estimado.

## D021 — Redesign do Reino: Planejador, Academia, Forja e Biblioteca (v0.6)

- **Data:** 04/12/2026 · **Autor:** Vinicius ("reformulação visual de alta fidelidade… use exclusivamente os dados reais").
- **Base:** protótipos das quatro telas, pranchas "UI Kit" e "elementos visuais" e `design-tokens.json` (marcado como proposta). Dos tokens, entraram só as cores de apoio (`deep`, `line`, `paper-soft`, `paper-line`, `purple-deep`, `green/blue/red-deep`); a troca de fontes (Inter nos títulos) **não** foi aplicada, por ser proposta e mudar a identidade aprovada (Pixelify Sans nos títulos).
- **Componentes do kit:** `src/components/ui/Realm.tsx` — faixa de abertura com cena, abas grandes, cartão do concurso ativo (sem logos de terceiros), selos de status, cartões KPI, painel com cabeçalho roxo, barra de progresso, barra segmentada e barra de ações.
- **Dados novos, todos reais:** baralhos de flashcards por aula na Biblioteca (total e devidos); no Planejador, aderência = tempo estimado dos últimos 7 dias ÷ horas planejadas, e revisão reservada = minutos de revisão na agenda dos próximos 7 dias.
- **Fora do escopo (sem dados):** estrelas de favorito, "mais assistido", notas rápidas e materiais salvos dos protótipos.

## D022 — Dois temas de aparência: Reino Legacy e Investigação Clássica (v0.7)

- **Data:** 04/12/2026 · **Autor:** Vinicius (pacote "Concurso Legacy — Dois Temas": `design-tokens.json` v1, `appearance.schema.json`, `appearance.defaults.json`, `CONTRASTE.md` e protótipos do tema investigativo).
- **Temas:** `reino-legacy` (padrão, identidade aprovada intacta) e `investigacao` (petróleo/carvão, papel bege, latão, carimbo vermelho; títulos em Special Elite, identificadores em IBM Plex Mono, corpo em Inter). Sem insígnias, brasões de órgãos ou vínculo institucional sugerido; a marca Concurso Legacy é a mesma nos dois.
- **Arquitetura:** atributos no `<html>` (`data-theme`, `data-density`, `data-font-scale`, `data-font-mode`, `data-contrast`, `data-textures`, `data-animations`, `data-reduced-motion`). O tema remapeia os tokens semânticos já usados por todas as telas (`--color-*`), então nenhuma tela foi duplicada e trocar o tema não remonta componentes nem interrompe aulas, avaliações ou processamentos. Estilos de componente do Investigação ficam num `@scope (…) to ([data-theme='reino-legacy'])`, permitindo miniaturas aninhadas.
- **Fonte da verdade dos valores:** `design/temas/design-tokens.json` → `src/styles/theme-tokens.css` (gerado; um teste confere a paridade).
- **Persistência:** por conta, em `profiles.preferences_json.appearance` (sem migração: campo JSON aditivo; registros antigos migram de `textSize`/`motion`/`decorations`). Endpoint `PATCH /api/profile/appearance` (Zod estrito, limite 60/10 min). `PUT /api/profile/preferences` preserva a aparência salva. `localStorage` é só cache por conta, lido por `public/theme-boot.js` antes do primeiro paint (CSP sem script inline); a saída da conta limpa o vínculo e volta ao padrão.
- **Som ambiente:** desligado e marcado como indisponível — não há trilhas licenciadas.
- **Assets por tema:** registro `src/lib/themeAssets.ts`; cenas vetoriais originais do Investigação geradas por `scripts/art/investigation-scenes.mjs`. Mapa da Jornada e Árvore de Habilidades mantêm a arte do Reino (são mapas funcionais com âncoras).

## D023 — Vários concursos, reaproveitamento de disciplinas, Estúdio e versões de aula (v0.8)

- **Data:** 05/12/2026 · **Autor:** Vinicius ("tem que ter um lugar pra eu selecionar os concursos… o português pode ser que dê pros dois editais", "cada micro conteúdo tem que ser que nem o NotebookLM, com mapa mental, flashcard, um infográfico… e do curso completo", "se gero um curso eu já gasto vários tokens e se sair tem que ficar salvo").
- **Concurso em estudo:** continua sendo `profiles.active_position_id` (já direcionava Academia, Planejador, Meu Dia, Arena, Bancas e Simulados). Novo seletor no menu lateral e no menu do celular; trocar refaz as consultas sem remontar a tela.
- **Reaproveitamento (sem IA):** disciplinas equivalentes entre concursos do mesmo usuário são detectadas de forma determinística (`shared/domain/subject-match.ts`: normalização, sinônimos de edital e Jaccard ≥ 0,75 — conservador). A cópia leva módulos, planos, aulas escritas, vídeos, leituras e o progresso nas etapas; tópicos do novo edital sem correspondência viram aulas planejadas em "Tópicos exclusivos deste edital". Nunca sobrescreve um curso existente. Avaliações são refeitas por concurso; o baralho de revisão espaçada permanece na disciplina de origem.
- **Versões de aula:** tabela `lesson_versions` (migração `0011`, aditiva, com backfill). Toda geração do Professor é guardada; reescrever em outro nível não descarta a anterior; restaurar não usa IA.
- **Geração que sobrevive à saída:** a geração já roda e grava no servidor; agora a tela consulta a cada 5 s enquanto houver algo "gerando" (Academia, curso e aula).
- **Professor v3 (`professor-v3`):** método explícito — ativação (desafio inicial), explicação em camadas, checkpoint de recuperação por seção, exemplos resolvidos com retirada gradual, elaboração, codificação dupla (esquema, mapa mental, infográfico), técnica Feynman, mnemônicos, intercalação (conexões) e repetição espaçada. Campos novos são opcionais: aulas v2 seguem válidas.
- **Estúdio:** por aula (infográfico, mapa mental, baralho, Feynman, mnemônicos, conexões). Aulas antigas recebem o Estúdio por um prompt menor (`estudio-v1`) a partir do texto salvo, uma única vez. Estúdio do curso e do concurso é determinístico (dados reais, sem IA). No infográfico, números só quando constam da norma ou regra.
- **Tema Investigação:** elementos de dossiê (rótulos datilografados, etiqueta com fita, abas de pasta, clipe, papel pautado com margem, alfinetes, numeração do menu, anel de café), todos decorativos.

## D024 — Salão dos Mestres: tutores-personagem por disciplina (v0.9)

- **Data:** 11/12/2026 · **Autor:** Vinicius ("quando importo o edital e a IA faz o planejamento, ela criasse vários agentes de IA… pra ser cada tutor da matéria e criasse uma sala virtual e esses agentes ficassem andando e se interagindo… personagens… com a estética do app… os agentes podem ser reaproveitados em outros editais").
- **Mestres, não agentes autônomos:** cada Mestre é uma persona persistida (`tutors`) sobre o mesmo motor do Mentor/Oráculo — mesmas regras, mesma trava durante avaliações, mesmos limites. Segue 11_INTEGRACAO_GEMINI ("não criar agentes autônomos complexos sem necessidade") e mantém o custo previsível.
- **Criação:** "Convocar Mestres" faz UMA chamada à Gemini (chave do usuário, papel `content`, prompt `mestres-v1`) para todas as disciplinas sem Mestre (até 16 por vez). Saída JSON validada por Zod; a aparência só aceita valores do catálogo do avatar (a IA não injeta cores nem camadas). Itens inválidos são descartados e a disciplina continua aguardando. Idempotente: disciplinas com Mestre nunca são tocadas.
- **Reaproveitamento sem IA:** Mestre de especialidade equivalente (regra determinística `sameSubject`, D023) é designado automaticamente na convocação e marcado como "reaproveitado". O usuário pode trocar, dispensar ou pedir um Mestre **novo** para a disciplina (`newFor`), que ignora a sugestão.
- **Estética:** 2D em pixel art 16 bits com o compositor de camadas do herói (contorno de 1 px). 3D foi descartado por contrariar a identidade visual aprovada (01/02_IDENTIDADE_VISUAL).
- **Salão:** passeio e encontros calculados no cliente (tique de 140 ms, pausável, desligado com movimento reduzido e com a aba oculta). As "conversas entre Mestres" usam falas curtas pré-geradas na criação — **assistir ao salão não gasta tokens**; a IA só é chamada quando o estudante conversa com um Mestre.
- **Conversa:** reaproveita `oracle_conversations` com `tutor_id` (migração `0012_salao_dos_mestres`, aditiva). A persona entra como bloco de caracterização marcado como dado; o programa do edital da disciplina do concurso ativo entra como contexto. Conversas com Mestres não aparecem na lista do Oráculo.
- **Personalização:** nome, título e aparência (editor do herói), sem IA. A persona (estilo de ensino) não é editável nesta versão.
- **Segurança e LGPD:** posse verificada pelo recurso pai em todas as rotas (IDOR → 404); Mestres entram na exportação e na exclusão da conta.
- **Limitações:** as falas do salão são genéricas (dicas de estudo, sem leis/números por regra do prompt); a equivalência "Matemática ≈ Matemática Financeira" da regra D023 faz a sugestão automática — por isso existe o "Novo"; a persona não usa o desempenho do estudante (próxima fase).

## D025 — Salão jogável, Duelo do Mestre, vínculo e Estúdio do Mestre (v0.10)

- **Data:** 11/12/2026 · **Autor:** Vinicius ("melhore os agentes, modelo e o estúdio deles, tem que ter interação que nem um video game"; "tem que subir tudo pra master, nada de PR").
- **Modo jogo:** o estudante controla o próprio herói no salão (setas/WASD; clique ou toque leva até o ponto; clicar num Mestre leva até ele e abre o diálogo). Perto de um Mestre aparece "!" e o botão **E — Falar**; o Mestre para e se vira para o herói. Quadros de caminhada (perna erguida 1 px) para herói e Mestres. Movimento dos Mestres pausável e desligado com movimento reduzido; o herói só se move por ação do usuário.
- **Diálogo de RPG:** retrato, nome em fita, texto letra a letra (completa com Enter/clique; instantâneo com movimento reduzido) e menu navegável por setas: *Me ensina algo* (conversa com IA), *Duelo de conhecimento*, *Uma dica rápida* (fala salva, sem IA), *Estúdio do Mestre*, *Até mais*.
- **Duelo do Mestre (`tutor_duels`, migração `0013_duelos_do_mestre`, aditiva):** UMA questão inédita de treino por chamada (papel `tutor`, prompt `duelo-v1`, JSON validado por Zod), sobre o tópico do programa menos duelado com aquele Mestre (intercalação). Alternativas embaralhadas no servidor; gabarito e explicação só saem depois da resposta; correção determinística e idempotente (vale a primeira resposta). Um duelo pendente é reaproveitado sem nova chamada. Não é avaliação formal: não entra em notas, Arena nem Bestiário; é bloqueado durante avaliação formal. Recompensa idempotente (`duelo:<id>`): acerto +15 XP e +3 moedas; tentativa +5 XP.
- **Vínculo (0–5 ♥):** calculado de eventos reais — pergunta feita ao Mestre = 1 ponto, duelo respondido = 1, duelo vencido = +2; níveis em 0/3/10/20/35/55 pontos. Entra na instrução do Mestre só como tom (mais caloroso), nunca muda conteúdo, notas ou acesso.
- **Estúdio do Mestre:** abas Aparência (editor do herói + prévia andando), Personalidade (temperamento, bordão, saudação, biografia, como ensina e falas do salão) e Modo de ensino (nível automático/básico/intermediário/avançado; método expositivo/socrático/prático; tamanho curta/média/detalhada). O modo de ensino vira diretivas na instrução enviada à Gemini (conversa e nível do duelo). Nada no Estúdio chama a IA.
- **Persona `mestres-v2`:** a convocação pede também reações ao duelo (`winLine`/`loseLine`) e 4–6 falas; personas v1 continuam válidas (campos opcionais com padrão).
- **Versionamento:** por pedido do autor, o trabalho vai direto para a `main` (sem pull request).
- **Correção (v0.10.1, 11/12/2026):** a convocação falhava com "A IA não devolveu um JSON válido" em modelos com raciocínio (o pensamento consome o limite de saída e a resposta chegava cortada). Agora: lotes de 4 disciplinas em paralelo, limite de 16.384 tokens por lote, recuperação item a item de JSON truncado, divisão automática do lote quando nada é aproveitável, correção de textos longos e de aparência fora do catálogo (em vez de descartar o Mestre) e aviso de quantas disciplinas ficaram para a próxima convocação. Duelo com limite de 8.192 tokens.
