import { z } from 'zod';

/**
 * Variáveis de ambiente do servidor. NUNCA importar este módulo no frontend.
 * Segredos jamais usam prefixo VITE_.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  VERCEL_ENV: z.enum(['development', 'preview', 'production']).optional(),
  TURSO_DATABASE_URL: z.string().min(1).optional(),
  TURSO_AUTH_TOKEN: z.string().min(1).optional(),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET deve ter pelo menos 32 caracteres.'),
  APP_ORIGIN: z.string().url().optional(),
  AUTH_DEV_EMAIL_LOG: z.enum(['true', 'false']).optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
});

export type ServerEnv = z.infer<typeof envSchema> & { databaseUrl: string; isProductionLike: boolean };

let cached: ServerEnv | null = null;

export class ConfigError extends Error {}

export function getEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    // Nunca imprimir valores: apenas os nomes das variáveis inválidas.
    const names = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new ConfigError(`Configuração de servidor inválida ou ausente: ${names}`);
  }
  const env = parsed.data;
  const isProductionLike =
    env.NODE_ENV === 'production' || env.VERCEL_ENV === 'preview' || env.VERCEL_ENV === 'production';
  let databaseUrl = env.TURSO_DATABASE_URL;
  if (!databaseUrl) {
    if (isProductionLike)
      throw new ConfigError('Configuração de servidor inválida ou ausente: TURSO_DATABASE_URL');
    databaseUrl = 'file:.data/dev.db';
  }
  if (isProductionLike && databaseUrl.startsWith('file:')) {
    throw new ConfigError('Banco local (file:) não é permitido em preview/produção.');
  }
  cached = { ...env, databaseUrl, isProductionLike };
  return cached;
}

/** Usado apenas em testes. */
export function resetEnvCache(): void {
  cached = null;
}
