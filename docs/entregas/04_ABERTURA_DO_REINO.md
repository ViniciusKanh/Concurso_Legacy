# Entrega 04 — Abertura do Reino (v0.4.0): pronto para o público

## Objetivo
Deixar a plataforma pronta para uso público e gratuito: cada estudante com a própria chave Gemini, e-mail pelo Gmail, controle de idade, controle de uso da IA, LGPD completa, qualidade do conteúdo (relatos + Revisor), plano de estudos versionado, questões oficiais, monitoramento, retenção, backup, páginas públicas, E2E e acessibilidade.

## Funcionalidades
- **Chave Gemini por estudante** (Configurações › Minhas chaves de IA): testada antes de salvar, cifrada, removível; YouTube opcional. Faixa no app enquanto faltar chave ou confirmação de e-mail.
- **E-mail Gmail** (senha de app cifrada) para confirmação de conta e redefinição de senha, com modelo HTML no estilo do reino e e-mail de teste.
- **Idade 18+**: data de nascimento no cadastro; página `/idade` para contas antigas; menores bloqueados com exclusão de conta.
- **Painel Admin › Plataforma e uso da IA**: uso de hoje/14 dias, por operação e por estudante; tetos (global, por estudante, YouTube); interruptor; manutenção e comunicado; Gmail; controlador LGPD; retenção + limpeza; CAPTCHA Turnstile.
- **Reportar erro** em aulas e questões; **Revisor** (`revisor-v1`) confere questões e suspende as erradas; fila no Painel Admin › Relatos de erro (corrigir gabarito, reativar, rejeitar).
- **Plano de estudos aprovado e versionado** (edital / incidência / adaptativo), com motivos por disciplina, comparação atual × proposta e histórico; Meu Dia usa o plano aprovado.
- **Questões oficiais** importadas das provas para o banco pessoal, com gabarito oficial informado pelo estudante (`analista-importa-v1` + regra determinística).
- **Monitoramento** (erros do servidor e do navegador agrupados, alerta por e-mail), página de erro de rota, **Vercel Cron** diário de limpeza/retenção, **backup e teste de restauração** por script.
- **Políticas** completas (Privacidade/Termos), **/status**, **/faq** com suporte, Open Graph, robots.txt, sitemap.xml, HSTS, moedas/cristais explicados.

## Banco
Migração `0009_publico`: `users.birth_date`, `user_secrets`, `content_reports`, `study_plans`, `error_events`, `editais.pdf_purged_at`, `past_exams.import_questions/imported_count/import_note/answer_key`, `questions.status/source_label/past_exam_id`.

## Dependências
- `nodemailer` (produção) — envio SMTP pelo Gmail.
- `@types/nodemailer`, `@axe-core/playwright` (desenvolvimento).

## Testes executados
- `npm run verify`: lint, typecheck, **104 testes** (17 arquivos; novos: `publico.test.ts` com 8 cenários e `backup.test.ts`), build e varredura de segredos — aprovado.
- `npm run test:e2e`: 2 aprovados (desktop e celular).
- `npm run test:flows` (novo): fluxo completo do estudante com IA simulada + auditoria axe (WCAG 2 A/AA, sem violações sérias/críticas) em configurações, aula, resultado, planejador, central, FAQ, status, privacidade, termos, landing, login e cadastro — 2 aprovados. Problemas de acessibilidade encontrados e corrigidos: calendário (papéis ARIA) e barras de progresso das missões.
- `npm run docs:capture`: prints atualizados (inclui 31–36).
- Restauração de backup testada (38 tabelas conferidas, integridade "ok").

## Correções feitas durante os testes
- Plano de Aula: a aula recém-escrita passa a entrar no cache antes de abrir (antes, a página podia mostrar "ainda não escrita").
- Resultado comentado: botão de relato fora de `<p>` (HTML inválido).

## Limitações e pendências
- Textos jurídicos completos, mas recomenda-se revisão por profissional.
- Domínio próprio e e-mail no domínio dependem de compra/configuração externa.
- A importação de questões depende da qualidade do PDF; questões com imagem não são importadas.
- Contraste de cores não entra na auditoria automática (tokens validados no design system).

## Execução
1. `npm run db:migrate` (0009) e `git push`.
2. Vercel: adicionar `CRON_SECRET`; Redeploy.
3. Painel Admin › Plataforma: Gmail (+ e-mail de teste), controlador, tetos.
4. Entrar na sua conta: informar a data de nascimento (pedida uma vez) e, se quiser, cadastrar sua própria chave Gemini.
