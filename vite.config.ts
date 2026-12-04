import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * Serve a API (server/http/router.ts) dentro do dev server, com o mesmo código executado na
 * Vercel Function `api/index.ts`. Variáveis do .env são injetadas apenas no processo Node,
 * nunca no bundle do cliente (somente VITE_* chegam ao navegador, e não usamos segredos com esse prefixo).
 */
function devApi(): Plugin {
  let migrated = false;
  return {
    name: 'concurso-legacy-dev-api',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/') && req.url !== '/api') return next();
        try {
          const adapter = await server.ssrLoadModule('/server/http/node-adapter.ts');
          if (!migrated) {
            // E2E de fluxo completo: IA simulada (somente no dev server, nunca no deploy).
            if (process.env.AI_FAKE === '1' && process.env.NODE_ENV !== 'production') {
              const fake = await server.ssrLoadModule('/tests/fixtures/fake-google.ts');
              fake.installFakeGoogle();
            }
            const { getEnv } = await server.ssrLoadModule('/server/env.ts');
            const { getDb } = await server.ssrLoadModule('/server/db/client.ts');
            const { runMigrations, getMigrationStatus } = await server.ssrLoadModule('/server/db/migrate.ts');
            if (getEnv().databaseUrl.startsWith('file:')) {
              await runMigrations(getDb());
            } else {
              // Banco remoto (Turso): nunca migrar automaticamente; avisar com clareza.
              const status = await getMigrationStatus(getDb());
              if (status.pending.length > 0) {
                const msg = `Banco Turso sem as migrações: ${status.pending.join(', ')}. Pare o servidor, rode "npm run db:migrate" e inicie de novo.`;
                server.config.logger.error(`\n[db] ${msg}\n`);
                res.statusCode = 503;
                res.setHeader('content-type', 'application/json; charset=utf-8');
                res.end(
                  JSON.stringify({
                    data: null,
                    error: { code: 'migrations_pending', message: msg },
                    requestId: 'dev',
                  }),
                );
                return;
              }
            }
            migrated = true;
          }
          const { handleApiRequest } = await server.ssrLoadModule('/server/http/router.ts');
          const origin = `http://${req.headers.host ?? 'localhost:5173'}`;
          const response = await handleApiRequest(adapter.toWebRequest(req, origin));
          await adapter.sendWebResponse(res, response);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) if (!(k in process.env)) process.env[k] = v;
  return {
    plugins: [react(), tailwindcss(), devApi()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
      },
    },
    build: { sourcemap: false, target: 'es2022' },
  };
});
