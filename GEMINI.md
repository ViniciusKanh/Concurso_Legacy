# GEMINI.md — Integração Gemini no Concurso Legacy

Estado na v0.1: **não integrada**. Nenhuma chamada à Gemini API existe no código.

Diretrizes para a v0.2 (Arquivo Real), conforme `11_INTEGRACAO_GEMINI.md`:

- Chamadas somente no servidor (`server/ai/`), com `GEMINI_API_KEY` e `GEMINI_MODEL` por ambiente. Nunca no cliente.
- Verificar documentação oficial (SDK, modelos, limites, preços) antes de fixar versões.
- Papéis como serviços + templates de prompt versionados: Escriba, Explorador, Analista, Estrategista, Pedagogo, Professor, Curador, Examinador, Revisor, Mentor, Observador, Coordenador.
- Saídas estruturadas validadas por Zod; retries limitados; cache; registro em `ai_usage` (tokens, custo estimado, versão de prompt).
- Documentos e respostas da IA são entradas não confiáveis: delimitar dados, ignorar instruções contidas em documentos, nunca executar comandos vindos deles.
- Processamento longo exige executor durável real (a tabela `jobs` sozinha não executa nada) — decisão D006 pendente.
