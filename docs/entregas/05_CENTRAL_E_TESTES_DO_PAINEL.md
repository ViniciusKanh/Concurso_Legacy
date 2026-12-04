# Entrega 05 — Central da Jornada (novo protótipo) e testes do Painel (v0.4.1)

## Objetivo
1. Permitir testar, no Painel Admin, o envio pelo Gmail e o anti-robô (Turnstile), com o resultado salvo no banco, e visualizar como os dados do controlador aparecem na Política de Privacidade.
2. Reconstruir a Central da Jornada (e o cabeçalho do jogo) fiel ao novo protótipo.

## Causa do problema relatado
- Ao salvar a senha de app (ou a chave secreta do Turnstile), o formulário da Plataforma era recriado a partir do banco e **perdia o que ainda não tinha sido salvo** (ex.: o endereço Gmail digitado). Sem o endereço salvo, o botão de teste ficava desativado. Corrigido: o formulário não é mais recriado, cada seção mostra "Alterações não salvas" e os testes salvam antes de testar.
- O anti-robô não tinha teste e o controlador não tinha prévia.

## Implementado
- **E-mail:** campo "Enviar e-mail de teste para", botão "Enviar teste"/"Salvar e enviar teste" sempre disponível, diagnóstico do que falta (endereço, senha de app) e erros do Gmail traduzidos; último resultado salvo (`status.emailTest`) e exibido ao abrir o painel.
- **Anti-robô:** "Testar anti-robô" renderiza o widget com a chave do site e valida o token no servidor (`siteverify`) com a chave secreta; mensagens para domínio não autorizado (110200), chave do site inválida, chave secreta inválida e token expirado; último resultado salvo (`status.captchaTest`).
- **Controlador:** prévia ao vivo do item "Quem é o controlador" (com o documento mascarado/completo/oculto), selo "Publicado na política" e link para a política publicada.
- **Central da Jornada:** faixa de título com coroa e ornamentos; cena do herói diante do castelo; "Aula em destaque"; "Concurso principal"; 4 indicadores (XP, aulas concluídas, horas realizado/planejado, acertos); "Mapa das Disciplinas"; "Missões de hoje" com checklist real e "Ver meu dia"; "Semana de estudos" (realizado × planejado por dia); "Ritmo do Herói"; "Conquistas recentes" (baú quando vazio); cartão do Oráculo.
- **Cabeçalho (HUD):** retrato, nome e nível, barra de XP central, moedas e cristais com "+" (leva às Missões), **sino de avisos com contador** (pendências reais: confirmar e-mail, chave Gemini, recompensas para resgatar, revisões do dia, monstros) e configurações.
- Novos ícones em pixel art: coroa e livro vermelho.

## Testes
- `npm run verify`: 105 testes (novo cenário do anti-robô; e-mail de teste com destinatário e resultado salvo) — aprovado.
- `npm run test:flows`: fluxo completo + auditoria axe (inclui a nova Central) — aprovado.
- `npm run test:e2e`: aprovado.
