/**
 * E2E dos fluxos críticos com IA simulada (AI_FAKE=1, banco descartável .data/e2e.db):
 * cadastro 18+ → chave Gemini própria → concurso → edital (upload, leitura, conferência, aprovação) →
 * curso → aula → relato de erro → avaliação → resultado → relato da questão (Revisor) → plano aprovado →
 * exclusão da conta. Ao final, auditoria de acessibilidade (axe) das telas principais.
 */
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PASSWORD = 'Cavaleiro2026!';
const email = `fluxo-${Date.now()}@exemplo.com`;
const PDF = Buffer.from('%PDF-1.7\n% edital ficticio de teste\n' + 'conteudo '.repeat(600) + '\n%%EOF');

/** Chamada à API com a sessão da página (cabeçalho anti-CSRF como o app). */
async function apiCall<T = unknown>(page: Page, method: 'GET' | 'POST', path: string, data?: unknown) {
  const r = await page.request.fetch(path, {
    method,
    data,
    headers: { 'x-cl-request': '1', origin: new URL(page.url()).origin },
  });
  const j = (await r.json()) as { data: T; error: { message: string } | null };
  if (!r.ok()) throw new Error(`${method} ${path} → ${r.status()}: ${j.error?.message}`);
  return j.data;
}

async function axe(page: Page, name: string) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    // Contraste é validado nos tokens do design system; a pixel art decorativa gera falsos positivos.
    .disableRules(['color-contrast'])
    .analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${name}: ${v.id} — ${v.help} (${v.nodes.length}x) ${v.nodes[0]?.target.join(' ')}`),
  ).toEqual([]);
}

test.describe.configure({ mode: 'serial' });

test('fluxo completo do estudante', async ({ page }) => {
  test.setTimeout(240_000);
  // 1) Cadastro com controle de idade.
  await page.goto('/cadastro');
  await page.getByLabel('Nome do herói').fill('Herói dos Fluxos');
  await page.getByLabel('E-mail').fill(email);
  await page.locator('input[autocomplete=new-password]').nth(0).fill(PASSWORD);
  await page.locator('input[autocomplete=new-password]').nth(1).fill(PASSWORD);
  await page.getByLabel('Data de nascimento').fill(`${new Date().getFullYear() - 16}-05-10`);
  await page.locator('label:has-text("Li e aceito") > span').first().click();
  await page.locator('button[type=submit]').click();
  await expect(page.getByText(/maiores de 18 anos/).first()).toBeVisible();
  await page.getByLabel('Data de nascimento').fill('1995-05-10');
  await page.locator('button[type=submit]').click();
  await expect(page).toHaveURL(/\/onboarding$/);

  const next = () => page.getByRole('button', { name: 'Avançar' }).click();
  await next();
  await next();
  await page.getByRole('radio', { name: 'Ensino superior completo' }).click();
  await page.getByRole('radio', { name: 'Já prestei concursos' }).click();
  await next();
  await page.getByRole('checkbox', { name: 'Fiscal e tributária' }).click();
  await next();
  await next();
  await page.getByRole('radio', { name: 'Mudar de carreira' }).click();
  await next();
  await page.getByRole('button', { name: 'Pular personalização' }).click();
  await page.getByRole('button', { name: 'Entrar na Central da Jornada' }).click();
  await expect(page).toHaveURL(/\/app$/);

  // 2) Sem chave: aviso claro; cadastra a própria chave Gemini (testada antes de salvar).
  await expect(page.getByText('Prepare seu grimório')).toBeVisible();
  await page.getByRole('link', { name: 'Configurar agora' }).click();
  await expect(page).toHaveURL(/aba=ia/);
  await page.locator('input[type=password]').first().fill('AIzaChaveDeTesteDoFluxo1234567890');
  await page.getByRole('button', { name: 'Testar e salvar' }).first().click();
  await expect(page.getByText(/Cadastrada ••••7890/)).toBeVisible();
  await axe(page, 'configuracoes');

  // 3) Concurso e edital (upload → leitura do Escriba → conferência → aprovação).
  await page.goto('/app/concursos/novo');
  await page.getByLabel('Órgão / Instituição').fill('Tribunal Regional do Trabalho da 15ª Região');
  await page.getByLabel('Cargo pretendido').fill('Analista Judiciário');
  await page.getByRole('button', { name: 'Salvar concurso' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/app/editais');
  await page
    .getByLabel('Escolher PDF do edital')
    .setInputFiles({ name: 'edital.pdf', mimeType: 'application/pdf', buffer: PDF });
  await page.getByRole('radio', { name: /^Vigente/ }).check();
  await page.getByRole('button', { name: 'Enviar e ler com o Escriba' }).click();
  await expect(page).toHaveURL(/\/app\/editais\/[\w-]+/, { timeout: 60_000 });
  await page
    .getByRole('radio', { name: /Analista Judiciário — Área Administrativa/ })
    .first()
    .check();
  await page.getByRole('button', { name: 'Aprovar programa' }).click();
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText(/aprovad/i).first()).toBeVisible({ timeout: 30_000 });

  // 4) Curso e aula (IA simulada), com nível e relato de erro na aula.
  const academia = await apiCall<{ subjects: Array<{ id: string; name: string }> }>(
    page,
    'GET',
    '/api/academia',
  );
  const adm = academia.subjects.find((s) => /Administrativo/.test(s.name))!;
  const course = await apiCall<{ modules: Array<{ lessons: Array<{ id: string }> }> }>(
    page,
    'POST',
    `/api/academia/subjects/${adm.id}/structure`,
  );
  const lessonId = course.modules[0]!.lessons[0]!.id;
  await page.goto(`/app/academia/aula/${lessonId}/plano`);
  await page.getByRole('button', { name: /Iniciar Aula/ }).click();
  await expect(page).toHaveURL(new RegExp(`/aula/${lessonId}$`), { timeout: 60_000 });
  await expect(page.getByRole('heading', { level: 1, name: /Aula 01/ })).toBeVisible({ timeout: 60_000 });
  await axe(page, 'aula');
  // 4b) D023: checkpoint de recuperação e Estúdio (infográfico, mapa mental, flashcards, Feynman).
  await page.getByRole('button', { name: 'Mostrar resposta' }).first().click();
  await expect(page.getByRole('button', { name: 'Acertei' }).first()).toBeVisible();
  await page.getByRole('tab', { name: /Estúdio/ }).click();
  const estudio = page.getByTestId('estudio');
  await expect(estudio.getByRole('figure', { name: /Infográfico/ })).toBeVisible();
  await expect(estudio.getByRole('tree')).toBeVisible();
  await estudio.getByRole('button', { name: /Pergunta · clique/ }).click();
  await expect(estudio.getByText(/Resposta · clique/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Versões salvas' })).toContainText('em uso');
  await axe(page, 'aula-estudio');
  await page.getByRole('tab', { name: /Conteúdo/ }).click();
  await page.getByRole('button', { name: 'Reportar', exact: true }).click();
  await page.getByLabel('O que está errado?').fill('O exemplo do item 2 cita a lei antiga de licitações.');
  await page.getByRole('button', { name: 'Enviar relato' }).click();
  await expect(page.getByText('Relato enviado.')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar', exact: true }).last().click();

  // 5) Avaliação → resultado → relato da questão (o Revisor confere na hora).
  await apiCall(page, 'POST', `/api/lessons/${lessonId}/quiz`);
  const att = await apiCall<{ id: string }>(page, 'POST', `/api/lessons/${lessonId}/attempt`);
  await page.goto(`/app/questoes/${att.id}`);
  await page.keyboard.press('a');
  await page.getByRole('button', { name: /Finalizar Avaliação/ }).click();
  await page.getByRole('button', { name: 'Entregar', exact: true }).click();
  await expect(page).toHaveURL(/resultado$/, { timeout: 30_000 });
  await axe(page, 'resultado');
  await page.getByRole('button', { name: 'Reportar', exact: true }).first().click();
  await page
    .getByLabel('O que está errado?')
    .fill('Acho que o gabarito errado: deveria ser outra alternativa.');
  await page.getByRole('button', { name: 'Enviar relato' }).click();
  await expect(page.getByText('O Revisor confirmou o problema.')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Fechar', exact: true }).last().click();

  // 6) Plano de estudos: aprovar a versão 1.
  await page.goto('/app/planejador');
  await expect(page.getByText('Plano sugerido (ainda não aprovado)')).toBeVisible();
  await page.getByRole('button', { name: 'Aprovar este plano' }).first().click();
  await expect(page.getByText('Plano aprovado — versão 1')).toBeVisible();
  await axe(page, 'planejador');

  // 7) Central e páginas públicas acessíveis.
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Central da Jornada' })).toBeVisible();
  await axe(page, 'central');
  for (const [path, title] of [
    ['/app/hoje', 'Meu Dia'],
    ['/app/missoes', 'Missões'],
    ['/app/concursos', 'Atlas dos Concursos'],
    ['/app/editais', 'Arquivo Real — Editais'],
    ['/app/academia', 'Academia Legacy'],
    ['/app/academia/forja', 'Forja do Conhecimento'],
    ['/app/biblioteca', 'Biblioteca do Legado'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await axe(page, path);
  }

  // 7b) Central de Atendimento: abre um chamado real e acompanha a conversa.
  await page.goto('/app/suporte');
  await expect(page.getByRole('heading', { name: 'Central de Atendimento', level: 1 })).toBeVisible();
  await axe(page, 'suporte');
  await page.getByRole('button', { name: 'Nova Solicitação' }).first().click();
  await page.getByLabel('Assunto').fill('Dúvida sobre o plano de estudos');
  await page.getByLabel('Mensagem').fill('Como redistribuo as horas do sábado?');
  await page.getByRole('dialog').getByRole('button', { name: 'Abrir solicitação' }).click();
  await expect(page).toHaveURL(/\/app\/suporte\/chamados\/[\w-]+/);
  await expect(page.getByText('Como redistribuo as horas do sábado?')).toBeVisible();
  await axe(page, 'chamado');
  await page.goto('/app/suporte/base');
  await expect(page.getByRole('heading', { name: 'Base de Conhecimento', level: 1 })).toBeVisible();
  await axe(page, 'base-de-conhecimento');
  for (const path of ['/faq', '/status', '/privacidade', '/termos']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await axe(page, path);
  }

  // 7b2) D023: segundo concurso e seletor do concurso em estudo (troca e volta).
  const second = await apiCall<{ positionId: string }>(page, 'POST', '/api/contests', {
    agency: 'Tribunal de Contas do Estado',
    positionName: 'Auditor',
    makePrimary: false,
  });
  await page.goto('/app/academia');
  const seletor = page.getByRole('complementary', { name: 'Menu lateral' }).getByLabel('Concurso em estudo');
  const original = await seletor.inputValue();
  await seletor.selectOption(second.positionId);
  await expect(page.getByText(/Agora estudando para Tribunal de Contas do Estado/)).toBeVisible();
  await expect(page.getByTestId('concurso-ativo').first()).toContainText('Tribunal de Contas do Estado');
  await axe(page, 'academia-concurso-2');
  await seletor.selectOption(original);
  await expect(page.getByTestId('concurso-ativo').first()).not.toContainText('Tribunal de Contas do Estado');

  // 7c) Aparência (D022): prévia sem salvar, aplicar, persistir após recarregar, atalho do HUD.
  const html = page.locator('html');
  await page.goto('/app/configuracoes?aba=aparencia');
  await expect(page.getByRole('radiogroup', { name: 'Tema visual' })).toBeVisible();
  await page.getByTestId('tema-investigacao').click();
  await expect(html).toHaveAttribute('data-theme', 'reino-legacy'); // rascunho não altera o app
  await page.getByRole('button', { name: 'Visualizar no app' }).click();
  await expect(html).toHaveAttribute('data-theme', 'investigacao');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(html).toHaveAttribute('data-theme', 'reino-legacy');
  await page.getByTestId('tema-investigacao').click();
  await page.getByRole('radio', { name: 'Compacta' }).click();
  await page.getByRole('radio', { name: 'Reduzir movimento' }).click();
  await page.getByRole('button', { name: 'Aplicar' }).click();
  await expect(page.getByText('Aparência aplicada e salva na sua conta.')).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'investigacao');
  await expect(html).toHaveAttribute('data-density', 'compact');
  await expect(html).toHaveAttribute('data-reduced-motion', 'true');
  await axe(page, 'aparencia-investigacao');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'investigacao');
  const saved = await apiCall<{ preferences: { appearance: { theme: string; density: string } } }>(
    page,
    'GET',
    '/api/profile',
  );
  expect(saved.preferences.appearance).toMatchObject({ theme: 'investigacao', density: 'compact' });
  for (const [path, title] of [
    ['/app', 'Central da Jornada'],
    ['/app/planejador', 'Planejador Inteligente de Estudos'],
    ['/app/academia', 'Academia Legacy'],
    ['/app/academia/forja', 'Forja do Conhecimento'],
    ['/app/biblioteca', 'Biblioteca do Legado'],
    ['/app/editais', 'Arquivo Real — Editais'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(html).toHaveAttribute('data-theme', 'investigacao');
    await axe(page, `${path} (investigação)`);
  }
  await page.getByTestId('alternar-tema').click();
  await expect(html).toHaveAttribute('data-theme', 'reino-legacy');
  await expect(page.getByText(/Tema Reino Legacy salvo/)).toBeVisible();
  await page.goto('/app/configuracoes?aba=aparencia');
  await page.getByRole('button', { name: 'Restaurar padrão' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restaurar' }).click();
  await expect(html).toHaveAttribute('data-density', 'comfortable');

  // 8) Exclusão da conta (com senha e confirmação).
  await page.goto('/app/configuracoes?aba=privacidade');
  await page
    .getByRole('button', { name: /Excluir minha conta/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=password]').fill(PASSWORD);
  await dialog.getByRole('textbox').last().fill('EXCLUIR');
  await dialog
    .getByRole('button', { name: /Excluir/ })
    .last()
    .click();
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'reino-legacy');
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(email);
  await page.locator('input[autocomplete=current-password]').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();
});

test('páginas públicas: landing, login e cadastro acessíveis', async ({ page }) => {
  for (const path of ['/', '/login', '/cadastro']) {
    await page.goto(path);
    await axe(page, path);
  }
});
