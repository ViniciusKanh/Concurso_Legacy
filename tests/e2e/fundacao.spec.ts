import { expect, test } from '@playwright/test';

const password = 'Cavaleiro2026';

test('cadastro → onboarding → Central → concurso → logout → login', async ({ page }, info) => {
  const email = `e2e-${info.project.name}-${Date.now()}@exemplo.com`;

  await page.goto('/app');
  await expect(page).toHaveURL(/\/login\?next=/);

  await page.goto('/cadastro');
  await page.getByLabel('Nome do herói').fill('Herói E2E');
  await page.getByLabel('E-mail').fill(email);
  await page.locator('input[autocomplete=new-password]').nth(0).fill(password);
  await page.locator('input[autocomplete=new-password]').nth(1).fill(password);
  await page.getByLabel('Data de nascimento').fill('1994-08-20');
  await page.locator('label:has-text("Li e aceito") > span').first().click();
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
  await expect(page.getByRole('heading', { name: 'Central da Jornada' })).toBeVisible();
  await expect(page.getByText('Nenhum concurso definido')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Central da Jornada' })).toBeVisible();

  await page.goto('/app/concursos/novo');
  await page.getByLabel('Órgão / Instituição').fill('Secretaria da Fazenda');
  await page.getByLabel('Cargo pretendido').fill('Auditor Fiscal');
  await page.getByRole('button', { name: 'Salvar concurso' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('main').getByText('Secretaria da Fazenda').first()).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  // Oráculo: abre pela navegação; mostra o chat (IA configurada) ou o estado honesto de indisponível.
  await page.goto('/app/oraculo');
  await expect(page.getByRole('heading', { name: /Oráculo/, level: 1 })).toBeVisible();
  await expect(
    page.getByText('O Oráculo está adormecido').or(page.getByRole('button', { name: 'Enviar' })),
  ).toBeVisible();

  // Telas novas abrem com estados vazios honestos para uma conta sem edital.
  await page.goto('/app/editais');
  await expect(page.getByRole('heading', { name: 'Arquivo Real — Editais', level: 1 })).toBeVisible();
  await expect(page.getByText('Nenhum edital importado')).toBeVisible();
  await page.goto('/app/heroi/habilidades');
  await expect(page.getByText('A árvore ainda não brotou')).toBeVisible();
  await page.goto('/app/planejador');
  await expect(page.getByText(/Falta o programa do edital|Falta a sua disponibilidade/)).toBeVisible();
  await page.goto('/app/jornada');
  await expect(page.getByRole('button', { name: /Análise do Edital: Em andamento/ })).toBeVisible();
  await page.goto('/app/academia');
  await expect(page.getByRole('heading', { name: 'Academia Legacy', level: 1 })).toBeVisible();
  await expect(page.getByText('Falta o programa do edital')).toBeVisible();
  await page.goto('/app/salao');
  await expect(page.getByRole('heading', { name: 'Salão dos Mestres', level: 1 })).toBeVisible();
  await expect(page.getByText('O salão espera o edital')).toBeVisible();
  await page.goto('/app/questoes');
  await expect(page.getByRole('heading', { name: 'Arena de Questões', level: 1 })).toBeVisible();
  await page.goto('/app/hoje');
  await expect(page.getByRole('heading', { name: 'Meu Dia', level: 1 })).toBeVisible();
  await page.goto('/app/conquistas');
  await expect(page.getByRole('heading', { name: 'Salão de Conquistas', level: 1 })).toBeVisible();
  await page.goto('/app/desempenho');
  await expect(page.getByRole('heading', { name: 'Observatório de Desempenho', level: 1 })).toBeVisible();

  await page.goto('/app/configuracoes');
  await page.getByRole('tab', { name: 'Privacidade e conta' }).click();
  await page.getByRole('button', { name: 'Encerrar sessão' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login\?next=/);

  await page.getByLabel('E-mail').fill(email);
  await page.locator('input[autocomplete=current-password]').fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
});
