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
  it('em produção sem TURSO_DATABASE_URL responde 503 sem vazar detalhes', async () => {
    setDbForTesting(null);
    process.env.NODE_ENV = 'production';
    delete process.env.TURSO_DATABASE_URL;
    resetEnvCache();
    const res = await api.fetch(new Request('https://exemplo.vercel.app/api/health'));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toMatch(/TURSO|AUTH_SECRET|file:/);
  });

  it('recusa banco local (file:) em preview', async () => {
    process.env.VERCEL_ENV = 'preview';
    process.env.TURSO_DATABASE_URL = 'file:.data/x.db';
    resetEnvCache();
    const res = await api.fetch(new Request('https://exemplo.vercel.app/api/health'));
    expect(res.status).toBe(503);
  });
});
