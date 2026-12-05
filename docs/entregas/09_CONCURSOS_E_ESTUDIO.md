# Entrega 09 — Vários concursos, Estúdio e aulas que não se perdem (v0.8.0)

## Objetivo

1. Escolher o **concurso em estudo** a qualquer momento, com o app inteiro mudando junto, e **reaproveitar** disciplinas em comum (ex.: Português) entre concursos sem gastar tokens.
2. Aulas mais **aprofundadas e dinâmicas**, conduzidas por técnicas de aprendizagem, com **Estúdio** estilo caderno de estudos (mapa mental, infográfico, flashcards) por aula, por curso e para o concurso completo.
3. **Nunca perder conteúdo gerado**: versões salvas e geração que sobrevive à saída da tela.
4. **Enriquecer o tema Investigação.**

Decisão: D023.

## O que foi implementado

### Concurso em estudo e reaproveitamento

- **Seletor no menu lateral** (desktop) e no menu do celular, mostrando o concurso ativo por extenso. Trocar refaz todas as consultas da conta sem remontar a tela e confirma "Agora estudando para…".
- **Disciplinas em comum:** na Academia, cada disciplina sem curso que tenha equivalente pronta em outro concurso mostra "Disciplina em comum", com aulas e cobertura dos tópicos (ex.: "cobrindo 12 de 12 tópicos").
- **Reaproveitar curso (sem IA):** a confirmação lista os tópicos que faltam. A cópia leva módulos, planos, aulas escritas, vídeos, leituras e o progresso. Os tópicos sem correspondência viram aulas planejadas em "Tópicos exclusivos deste edital".
  - Nunca sobrescreve um curso existente.
  - As avaliações são refeitas para o novo concurso.

### Aulas (Professor v3) e Estúdio

- **Método de ensino no prompt:** desafio inicial, explicação em camadas, **checkpoint "Pare e responda"** ao fim de cada seção (com autoavaliação), exemplos resolvidos com retirada gradual, técnica **Feynman**, **mnemônicos**, **conexões** entre assuntos e flashcards.
  - Seções mais longas (6 a 10, de 300 a 700 palavras).
  - Limite de saída ampliado para 49 152 tokens.
- **Aba Estúdio da aula:** infográfico, mapa mental recolhível (navegável como árvore), baralho de flashcards (virar, navegar com ←/→, embaralhar, marcar sabidos), Feynman com resposta-modelo, mnemônicos e conexões.
- **Aulas antigas:** botão "Montar Estúdio" gera só os materiais a partir do texto salvo, com um prompt menor (`estudio-v1`). Roda uma única vez; depois, nenhuma chamada.
- **Estúdio do curso** (aba na disciplina) e **Visão do Curso** (Academia): infográfico e mapa mental com os dados reais (módulos, aulas, carga, tópicos, peso, questões, progresso e notas), sem IA.

### Conteúdo salvo

- **Versões salvas:** cada geração é guardada em `lesson_versions`, e a aula mostra a lista com "Restaurar" (sem IA). Reescrever em outro nível não apaga mais a versão anterior.
- **Atualização automática:** se o estudante sair durante a geração, o servidor termina e grava. Ao voltar, a tela se atualiza a cada 5 s até o conteúdo aparecer.

### Tema Investigação

- **Peças de dossiê:** rótulo datilografado acima dos títulos, título como etiqueta de papel presa com fita, abas de pasta, cartão do concurso como etiqueta com selo vermelho, clipe nos painéis de papel, papel pautado com margem vermelha (com texturas ativadas), alfinetes nos cartões em grade, seções do menu numeradas, anel de café na mesa.
- **Estúdio:** infográfico e mapa mental com aparência de ficha técnica.

### Correções encontradas no caminho

- **Celular:** a barra fixa do rodapé escondia elementos focados ou rolados até a vista; corrigido com `scroll-padding-bottom`.
- **Título da aula no celular:** ficava espremido pelo selo de nível e pelo botão Reportar; agora quebra a linha.

## Banco de dados

- **Migração `0011_versoes_de_aula`:** cria a tabela `lesson_versions` (FK com cascata, índice único `lesson_id + version`) e faz o backfill da versão atual de cada aula já escrita.
  - É aditiva e não altera dados existentes.
  - **Aplicar antes do deploy:** `npm run db:migrate`.

## APIs

- `POST /api/academia/subjects/:id/reuse` `{ sourceSubjectId }`: copia o curso equivalente (posse das duas disciplinas, equivalência e ausência de curso conferidas no servidor; limite de 30 por hora).
- `POST /api/lessons/:id/studio`: gera o Estúdio de aula antiga (cota de IA `estudio`); idempotente se já existir.
- `POST /api/lessons/:id/versions/:version/restore`: restaura uma versão (limite de 60 por hora).
- `GET /api/academia`: inclui `reuse` por disciplina.
- `GET /api/lessons/:id`: inclui `versions` e `hasStudio`.

## Arquivos

**Criados:**

- `shared/domain/subject-match.ts`
- `server/services/course-reuse.ts`
- `src/components/layout/ContestSwitcher.tsx`
- `src/features/academia/studio.tsx`
- `src/features/academia/courseStudio.tsx`
- `drizzle/0011_versoes_de_aula.sql`
- `tests/integration/multi-concurso.test.ts`
- `tests/unit/subject-match.test.ts`

**Modificados:**

- `server/db/schema.ts`
- `server/ai/academia.ts`
- `server/services/academia.ts`
- `server/http/router.ts`
- `shared/schemas/academia.ts`
- `shared/api.ts`
- `src/lib/academia.ts` (atualização automática)
- `src/features/academia/{AcademiaPage,SubjectPage,LessonPage}.tsx`
- `src/components/layout/{Sidebar,AppShell}.tsx`
- `src/components/ui/{Realm,Board}.tsx`
- `src/styles/{themes,index}.css`
- `tests/fixtures/demo-ai.ts` (aula v3 de demonstração com conteúdo jurídico verificado)
- `scripts/docs-seed.ts` (segundo concurso de demonstração)
- `tests/flows/fluxos.spec.ts`
- `tests/e2e/fundacao.spec.ts`
- `README.md`, `docs/00_DECISOES.md`, `shared/domain/changelog.ts`, `package.json`

## Dependências

Nenhuma nova.

## Testes executados

- `npm run verify` (lint, typecheck, testes, build, varredura de segredos): **aprovado**, com **143 testes** em 22 arquivos, 21 deles novos.
  - **Unitários:** equivalência de disciplinas (cinco pares iguais e quatro diferentes, entre eles "Direito do Trabalho" ≠ "Direito Processual do Trabalho"), cobertura de tópicos, compatibilidade das aulas v2, validação da aula v3, descarte de mapa e infográfico pobres demais.
  - **Integração:**
    - A troca de concurso muda a Academia.
    - Não é possível ativar concurso de outra conta (404).
    - O reaproveitamento copia aulas e progresso sem registrar uso de IA, recusa segunda cópia (409), disciplinas não equivalentes ou do mesmo concurso (422) e de outra conta (404).
    - Reescrever guarda a versão anterior; restaurar volta nível e conteúdo; versão inexistente dá 404.
    - O Estúdio de aula antiga usa uma chamada e depois nenhuma, sem alterar a teoria.
    - Isolamento entre contas.
- `npm run test:flows`: **2/2**. Inclui checkpoint, aba Estúdio (infográfico, mapa mental e virar flashcard), "Versões salvas", segundo concurso no seletor (trocar e voltar) e axe na aula com Estúdio e na Academia do segundo concurso.
- `npm run test:e2e`: **2/2** (desktop e celular). O teste da Central passou a procurar o concurso no conteúdo principal, porque o nome agora também aparece no seletor.

## Evidências

`docs/entregas/img/09/`:

- `01-seletor-e-reaproveitamento.png`: trocar de concurso, confirmação do reaproveitamento, curso copiado e Visão do curso.
- `02-estudio-reino.png` e `03-estudio-investigacao.png`: aula, Estúdio da aula e do curso.
- `04-celular-390.png`: seletor no menu e Estúdio nos dois temas.

## Limitações e pendências

- **Sem geração real nesta entrega:** o conteúdo v3 não foi gerado com a Gemini real (o ambiente de desenvolvimento usa IA simulada). Recomenda-se gerar uma aula de verdade no preview e conferir tamanho, tempo e custo.
- **Custo maior por aula:** aulas v3 são mais longas que as v2.
- **Avaliações:** no curso reaproveitado são geradas de novo ao abrir cada aula, o que usa a cota da IA.
- **Flashcards:** o baralho de revisão espaçada não é copiado no reaproveitamento (evita cartões duplicados na agenda) e continua na disciplina de origem.
- **Disciplinas com nome muito diferente** (ex.: "Língua Portuguesa e Redação" × "Português") não são consideradas equivalentes; nesses casos, gere o curso normalmente.
- **Vídeos:** continuam um conjunto por aula. Sem chave do YouTube, a busca automática responde 409 e a aula segue sem vídeo (comportamento já existente).
- **Explicação Feynman:** o texto do estudante não é salvo (fica só na tela).

## Plano de reversão

1. Reverter o commit da v0.8.0. A tabela `lesson_versions` pode permanecer, porque o código anterior a ignora.
2. Reversão parcial do prompt: voltar `PROFESSOR_PROMPT_VERSION` para v2. As aulas v3 continuam legíveis.
