import { afterEach, describe, expect, it } from 'vitest';
import { resetEnvCache } from '../../server/env.js';
import { setDbForTesting } from '../../server/db/client.js';
import api from '../../api/index.js';

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  resetEnvCache();
  setDbForTesting(null);
});

describe('configuração de servidor (Vercel Function)', () => {
  it('em produção sem TURSO_DATABASE_URL responde 503; só o health cita o nome (nunca valores)', async () => {
    setDbForTesting(null);
    process.env.NODE_ENV = 'production';
    delete process.env.TURSO_DATABASE_URL;
    resetEnvCache();
    const res = await api.fetch(new Request('https://exemplo.vercel.app/api/auth/session'));
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toMatch(/TURSO|AUTH_SECRET|file:/);
    const health = await api.fetch(new Request('https://exemplo.vercel.app/api/health'));
    const text = JSON.stringify(await health.json());
    expect(text).toContain('TURSO_DATABASE_URL');
    expect(text).not.toMatch(/file:|libsql:/);
  });

  it('recusa banco local (file:) em preview', async () => {
    process.env.VERCEL_ENV = 'preview';
    process.env.TURSO_DATABASE_URL = 'file:.data/x.db';
    resetEnvCache();
    const res = await api.fetch(new Request('https://exemplo.vercel.app/api/health'));
    expect(res.status).toBe(503);
  });
});

describe('health em produção sem variáveis', () => {
  it('lista os nomes das variáveis ausentes e trata vazias como ausentes', async () => {
    const { handleApiRequest } = await import('../../server/http/router.js');
    const { resetEnvCache } = await import('../../server/env.js');
    const saved = { ...process.env };
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.TURSO_DATABASE_URL;
      process.env.APP_ORIGIN = '';
      resetEnvCache();
      const r = await handleApiRequest(new Request('https://app.exemplo.com/api/health'));
      expect(r.status).toBe(503);
      const body = (await r.json()) as { error: { message: string } };
      expect(body.error.message).toContain('TURSO_DATABASE_URL');
      expect(body.error.message).not.toContain('APP_ORIGIN');
      const other = await handleApiRequest(new Request('https://app.exemplo.com/api/auth/session'));
      expect(((await other.json()) as { error: { message: string } }).error.message).not.toContain('TURSO');
    } finally {
      process.env = saved;
      resetEnvCache();
    }
  });
});
