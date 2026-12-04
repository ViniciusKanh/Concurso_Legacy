import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { DEMO } from './demo.js';
import { writeGif } from './gif.js';

/**
 * Percorre o app como a conta de demonstração e gera, em docs/media/:
 *  - screens/desktop-*.png e screens/mobile-*.png (prints)
 *  - tour.gif (animação exibida no README)
 *  - tour-desktop.webm (vídeo do tour, para apresentações)
 */
const OUT = 'docs/media';
const SCREENS = `${OUT}/screens`;

async function settle(page: Page, ms = 900) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.waitForTimeout(ms);
}

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill(DEMO.email);
  await page.locator('input[autocomplete=current-password]').fill(DEMO.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/app');
  await settle(page, 1200);
}

/** IDs gerados pelo seed (lidos sob demanda: o seed roda junto com o servidor de documentação). */
const id = (k: string) => () =>
  (JSON.parse(readFileSync('.data/docs-ids.json', 'utf8')) as Record<string, string>)[k]!;
type Route = string | (() => string);
const at = (r: Route) => (typeof r === 'string' ? r : r());

/** Roteiro: [arquivo, rota, ação opcional antes do print]. */
const TOUR: Array<[string, Route, ((p: Page) => Promise<void>)?]> = [
  ['01-central', '/app'],
  [
    '02-meu-heroi',
    '/app/heroi',
    async (p) => {
      await p.getByRole('tab', { name: 'Traje' }).click();
    },
  ],
  [
    '03-oraculo',
    '/app/oraculo',
    async (p) => {
      await p.locator('aside a[href*="?c="]').first().click();
    },
  ],
  ['04-meus-concursos', '/app/concursos'],
  ['05-configuracoes', '/app/configuracoes'],
  [
    '06-admin-configuracao',
    '/admin',
    async (p) => {
      await p.getByRole('tab', { name: /Configura/ }).click();
      await p.getByText('Modelo ativo:').first().scrollIntoViewIfNeeded();
    },
  ],
  ['07-arquivo-real', '/app/editais'],
  ['08-mapa-da-jornada', '/app/jornada'],
  ['09-arvore-de-habilidades', '/app/heroi/habilidades'],
  ['10-planejador', '/app/planejador'],
  ['11-observatorio', '/app/desempenho'],
  [
    '12-conferencia-do-edital',
    '/app/editais',
    async (p) => {
      await p.locator('main a[href^="/app/editais/"]').first().click();
    },
  ],
  ['13-academia', '/app/academia'],
  ['14-forja', '/app/academia/forja'],
  ['15-disciplina', () => `/app/academia/${id('subject')()}`],
  ['16-plano-de-aula', () => `/app/academia/aula/${id('lesson')()}/plano`],
  ['17-aula', () => `/app/academia/aula/${id('lesson')()}`],
  ['18-arena', '/app/questoes'],
  ['19-avaliacao', () => `/app/questoes/${id('attempt')()}`],
  ['20-resultado', () => `/app/questoes/${id('result')()}/resultado`],
  ['21-simulados', '/app/simulados'],
  ['22-bestiario', '/app/erros'],
  ['23-revisoes', '/app/revisoes'],
  ['24-meu-dia', '/app/hoje'],
  ['25-missoes', '/app/missoes'],
  ['26-conquistas', '/app/conquistas'],
  ['27-biblioteca', '/app/biblioteca'],
  ['28-bancas', '/app/bancas'],
  ['29-mapa-de-incidencia', '/app/bancas/incidencia'],
  ['30-provas-anteriores', '/app/bancas/provas'],
  ['31-minhas-chaves-de-ia', '/app/configuracoes?aba=ia'],
  ['32-admin-plataforma', '/admin?aba=plataforma'],
  ['33-admin-relatos', '/admin?aba=relatos'],
  ['34-status', '/status'],
  ['35-faq', '/faq'],
  ['36-privacidade', '/privacidade'],
  ['37-central-de-atendimento', '/app/suporte'],
  ['38-minhas-solicitacoes', '/app/suporte/chamados'],
  ['39-base-de-conhecimento', '/app/suporte/base'],
  ['40-central-de-operacoes', '/admin/operacoes'],
];

test('captura de telas, GIF e vídeo para a documentação', async ({ browser }) => {
  rmSync(SCREENS, { recursive: true, force: true });
  mkdirSync(SCREENS, { recursive: true });

  // Público: página inicial e login.
  const pub = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pp = await pub.newPage();
  await pp.goto('/');
  await settle(pp);
  await pp.screenshot({ path: `${SCREENS}/desktop-00-inicio.png` });
  await pp.goto('/login');
  await settle(pp);
  await pp.screenshot({ path: `${SCREENS}/desktop-00-login.png` });
  await pub.close();

  // Desktop com vídeo.
  // Vídeo exige o ffmpeg do Playwright (npx playwright install ffmpeg); sem ele, segue só com prints.
  let ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: 'test-results/docs-video', size: { width: 1280, height: 800 } },
  });
  let page: Page;
  try {
    page = await ctx.newPage();
  } catch {
    console.warn(
      '[docs] ffmpeg do Playwright ausente: vídeo não será gravado (npx playwright install ffmpeg).',
    );
    await ctx.close().catch(() => undefined);
    ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    page = await ctx.newPage();
  }
  await login(page);
  for (const [name, route, act] of TOUR) {
    await page.goto(at(route));
    await settle(page);
    if (act) {
      await act(page);
      await settle(page, 700);
    }
    await page.screenshot({ path: `${SCREENS}/desktop-${name}.png` });
    await page.waitForTimeout(800); // pausa para o vídeo
  }
  const video = page.video();
  await ctx.close();
  if (video) {
    try {
      copyFileSync(await video.path(), `${OUT}/tour-desktop.webm`);
    } catch {
      console.warn('[docs] o vídeo não foi gerado (ffmpeg do Playwright ausente ou incompatível).');
    }
  }

  // GIF: quadros menores (960×600) para manter o README leve.
  const gctx = await browser.newContext({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 0.8 });
  const gp = await gctx.newPage();
  await login(gp);
  const frames: Buffer[] = [];
  for (const [, route, act] of TOUR.filter(([n]) => /^(01|08|13|17|19|20|24)-/.test(n))) {
    await gp.goto(at(route));
    await settle(gp);
    if (act) {
      await act(gp);
      await settle(gp, 600);
    }
    frames.push(await gp.screenshot());
  }
  await gctx.close();
  writeGif(`${OUT}/tour.gif`, frames);

  // Celular.
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const mp = await mctx.newPage();
  await login(mp);
  for (const [name, route] of [
    ['01-central', '/app'],
    ['03-oraculo', '/app/oraculo'],
    ['02-meu-heroi', '/app/heroi'],
    ['08-mapa-da-jornada', '/app/jornada'],
    ['10-planejador', '/app/planejador'],
    ['13-academia', '/app/academia'],
    ['17-aula', () => `/app/academia/aula/${id('lesson')()}`],
    ['19-avaliacao', () => `/app/questoes/${id('attempt')()}`],
    ['24-meu-dia', '/app/hoje'],
  ] as Array<[string, Route]>) {
    await mp.goto(at(route));
    await settle(mp);
    await mp.screenshot({ path: `${SCREENS}/mobile-${name}.png` });
  }
  await mctx.close();
});
