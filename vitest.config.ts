import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    environment: 'node',
    env: {
      NODE_ENV: 'test',
      AUTH_SECRET: 'test-secret-only-for-automated-tests-0123456789',
    },
    testTimeout: 30_000,
    fileParallelism: false,
  },
});
