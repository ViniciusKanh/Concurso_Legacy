# Entrega 08 — Dois temas de aparência (v0.7.0)

## Objetivo

Oferecer duas experiências visuais completas e equivalentes em funcionalidade — **Reino Legacy** (padrão) e **Investigação Clássica** — escolhidas pelo próprio estudante em **Configurações › Aparência** e salvas na conta. Decisão: D022.

## O que foi implementado

- **Configurações › Aparência** (antiga aba "Interface"; o link `?aba=interface` continua funcionando): cartões de tema com miniatura real de cada tema, contraste (padrão/alto), densidade (confortável/compacta), fonte dos títulos (temática/legível), tamanho do texto (pequeno/normal/grande/muito grande), texturas, animações e movimento reduzido.
  - O rascunho não altera o app; a miniatura "Prévia" mostra o resultado.
  - **Visualizar no app** aplica temporariamente em toda a interface, sem salvar; **Cancelar** ou sair da aba desfaz.
  - **Aplicar** só anuncia sucesso após resposta do servidor; em erro, o rascunho fica e há **Tentar novamente**.
  - **Restaurar padrão** pede confirmação.
  - **Som ambiente e volume:** visíveis, desabilitados e identificados como indisponíveis (sem trilhas licenciadas).
- **Atalho no HUD** (ícone ao lado de Configurações): alterna o tema na hora e salva; se o servidor recusar, volta ao anterior e avisa.
- **Aplicação antes do primeiro paint** (`public/theme-boot.js`, compatível com a CSP), cache por conta, limpeza ao sair/excluir a conta, isolamento entre contas e respostas atrasadas ignoradas (o perfil é sempre da sessão atual).
- **Tema Investigação** em todas as telas: tokens remapeados, painéis de dossiê, papel envelhecido (textura opcional), botões de latão/papel, barra lateral com aba de pasta e marcador vermelho, HUD em grafite, ícones em tom sépia, e cenas vetoriais originais (mesa do investigador, arquivo de aço, prédio genérico em sépia, quadro de evidências) servidas pelo registro de assets por tema.

## Cobertura de rotas

Todas as rotas autenticadas e as públicas usam os mesmos componentes e tokens, então mudam juntas. Validadas visualmente nos dois temas: Central da Jornada, Planejador, Academia, Forja, Biblioteca, Oráculo, Configurações › Aparência (1600 px); Central e Aparência em 1440, 1920, 768 e 390 px; Academia em 390 px. Auditadas com axe no tema Investigação: Aparência, Central, Planejador, Academia, Forja, Biblioteca, Arquivo Real. Demais telas (Meu Dia, Missões, Atlas, Inteligência de Bancas, Arena, Simulados, Suporte, Painel Admin, páginas públicas) herdam o tema pelos tokens e não foram fotografadas uma a uma.

## Arquivos

**Criados:** `shared/schemas/appearance.ts`, `src/lib/appearance.ts`, `src/lib/themeAssets.ts`, `src/styles/themes.css`, `src/styles/theme-tokens.css` (gerado), `src/features/settings/AppearanceTab.tsx`, `src/components/layout/ThemeToggle.tsx`, `public/theme-boot.js`, `scripts/build-theme-tokens.mjs`, `scripts/art/investigation-scenes.mjs`, `src/assets/scenes/inv-{desk,archive,building,corkboard}.svg`, `design/temas/*` (pacote de design), `tests/unit/appearance.test.ts`, `tests/integration/appearance.test.ts`.

**Modificados:** `shared/schemas/profile.ts`, `shared/api.ts`, `server/services/profile.ts`, `server/http/router.ts`, `src/lib/preferences.ts`, `src/lib/session.ts`, `index.html`, `src/main.tsx`, `src/styles/index.css`, `src/components/layout/{AppShell,HeroHUD,Sidebar}.tsx`, `src/components/pixel/PixelIcon.tsx`, `src/components/ui/Realm.tsx`, `src/features/settings/SettingsPage.tsx`, `src/features/auth/{AuthLayout,AgeGatePage}.tsx`, páginas com cenas (Central, Planejador, Academia, Forja, Atlas, Oráculo, Suporte), `src/features/profile/ChoiceGrid.tsx` e componentes com fundo de papel fixo (agora `bg-paper-soft`, tokenizado), `tests/flows/fluxos.spec.ts`.

## Banco e dependências

- **Banco:** nenhuma migração. A aparência é um campo aditivo no JSON de preferências; atualização atômica com `json_set`.
- **Dependências:** `@fontsource/special-elite` (Apache-2.0) e `@fontsource/ibm-plex-mono` (OFL-1.1), servidas pelo próprio app (CSP `font-src 'self'`).

## Testes executados

- `npm run verify` — lint, typecheck, **122 testes** (20 arquivos; 12 novos), build e varredura de segredos: **aprovado**.
- Unitários: padrão = `appearance.defaults.json`, schema estrito, migração das preferências antigas, aparência inválida, alto contraste × textura, paridade `design-tokens.json` ↔ `theme-tokens.css`, valores aceitos pelo boot.
- Integração: exige sessão, salva e preserva as demais preferências, `PUT /preferences` não desfaz o tema, 422 sem alterar o salvo, isolamento entre contas.
- `npm run test:flows` — **2/2**. Novo trecho: rascunho não muda o app, prévia e cancelamento, aplicar (densidade compacta + movimento reduzido), persistência após recarregar, axe em 7 telas no Investigação, atalho do HUD, restaurar padrão, volta ao padrão após excluir a conta.
- `npm run test:e2e` — **2/2** (desktop e mobile). A primeira tentativa falhou com um servidor de desenvolvimento paralelo ainda ativo; passou após encerrá-lo.
- Contraste (axe `color-contrast`, só diagnóstico): Investigação **0** ocorrências em Central, Planejador, Academia, Biblioteca e Aparência.

## Evidências

`docs/entregas/img/08/`: `reino-legacy-desktop-1600.png`, `investigacao-desktop-1600.png`, `breakpoints-central.png` (1440/1920/768), `mobile-390.png`, e as duas telas de Aparência.

## Limitações e pendências

- Som ambiente indisponível até haver áudio licenciado.
- `@scope` exige navegadores atuais (Chrome/Edge 118+, Safari 17.4+, Firefox 146+). Em navegadores mais antigos o Investigação aplica as cores, mas mantém as molduras pixeladas do Reino.
- Mapa da Jornada e Árvore de Habilidades mantêm a arte pixelada (mapas funcionais); personagens e Oráculo seguem em pixel art nos dois temas.
- Reino Legacy: o selo "Alta" do Planejador tem contraste 2,71:1 (problema anterior a esta entrega, não alterado).
- `npm run docs:capture` não foi reexecutado; as imagens da documentação geral continuam no tema Reino.

## Plano de reversão

1. Sem migração de banco: reverter o commit da v0.7.0 volta o app ao tema único; o campo `appearance` no JSON é ignorado com segurança.
2. Reversão parcial: forçar `reino-legacy` removendo `investigacao` de `THEMES` (os perfis salvos com ele caem no padrão pela migração do schema).
