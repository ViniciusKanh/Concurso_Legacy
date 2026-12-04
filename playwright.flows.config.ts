import { defineConfig } from '@playwright/test';

/**
 * E2E dos fluxos críticos (cadastro → edital → aula → avaliação → relato → plano → exclusão) + auditoria axe.
 * Servidor ISOLADO na porta 5198, banco descartável (.data/e2e.db) e IA simulada (AI_FAKE=1).
 * Nunca usa o seu Turso nem chaves reais.   npm run test:flows
 */
const executablePath = process.env.PW_CHROME_PATH;
const PORT = 5198;

export default defineConfig({
  testDir: 'tests/flows',
  timeout: 240_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    actionTimeout: 20_000,
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: `node -e "require('fs').rmSync('.data/e2e.db',{force:true})" && npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      TURSO_DATABASE_URL: 'file:.data/e2e.db',
      TURSO_AUTH_TOKEN: 'local',
      AUTH_SECRET: 'e2e-local-apenas-nao-usar-em-producao-1234567890',
      SECRETS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
      GEMINI_API_KEY: '',
      GEMINI_MODEL: 'modelo-demo',
      YOUTUBE_API_KEY: '',
      APP_ORIGIN: `http://localhost:${PORT}`,
      AUTH_DEV_EMAIL_LOG: 'false',
      AI_FAKE: '1',
    },
  },
});
