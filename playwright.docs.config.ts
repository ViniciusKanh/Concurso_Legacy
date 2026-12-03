import { defineConfig } from '@playwright/test';

/**
 * Captura automática de telas e vídeos para a documentação: npm run docs:capture
 * Sobe um servidor ISOLADO na porta 5199 com banco descartável (.data/docs.db) e dados de demonstração.
 * Nunca usa o seu Turso nem as suas chaves (as variáveis abaixo têm prioridade sobre o .env).
 */
const executablePath = process.env.PW_CHROME_PATH;
const PORT = 5199;

export default defineConfig({
  testDir: 'tests/docs',
  timeout: 240_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    launchOptions: executablePath ? { executablePath } : {},
  },
  webServer: {
    command: `npx tsx scripts/docs-seed.ts && npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      TURSO_DATABASE_URL: 'file:.data/docs.db',
      TURSO_AUTH_TOKEN: 'local',
      AUTH_SECRET: 'documentacao-local-apenas-nao-usar-em-producao-123456',
      SECRETS_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString('base64'),
      GEMINI_API_KEY: 'AIzaDEMONSTRACAO-nao-e-uma-chave-real',
      YOUTUBE_API_KEY: '',
      APP_ORIGIN: `http://localhost:${PORT}`,
      AUTH_DEV_EMAIL_LOG: 'false',
    },
  },
});
