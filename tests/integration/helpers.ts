import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDb, setDbForTesting } from '../../server/db/client.js';
import { runMigrations } from '../../server/db/migrate.js';
import { handleApiRequest } from '../../server/http/router.js';
import { resetEnvCache } from '../../server/env.js';

export const ORIGIN = 'http://localhost:5173';

/** Banco libSQL real em arquivo temporário (mesmo motor do Turso), migrado do zero. */
export async function freshDatabase() {
  resetEnvCache();
  const dir = mkdtempSync(join(tmpdir(), 'cl-test-'));
  const created = createDb(`file:${join(dir, 'test.db')}`);
  await runMigrations(created.db);
  setDbForTesting(created);
  return created;
}

/** Cliente HTTP com cookie jar, simulando o navegador na mesma origem. */
export class TestClient {
  cookie = '';
  constructor(private ip = '10.0.0.1') {}

  async call(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}) {
    const headers: Record<string, string> = {
      origin: ORIGIN,
      'x-cl-request': '1',
      'x-forwarded-for': this.ip,
      ...extraHeaders,
    };
    if (this.cookie) headers.cookie = this.cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await handleApiRequest(
      new Request(`${ORIGIN}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0]!;
      this.cookie = /Max-Age=0/.test(c) ? '' : pair;
    }
    const json = res.status === 204 ? null : await res.json();
    return { status: res.status, json, headers: res.headers };
  }
}

export const strongPassword = 'Cavaleiro2026!';

export async function signupUser(client: TestClient, email: string, name = 'Herói Teste') {
  return client.call('POST', '/api/auth/signup', {
    name,
    email,
    password: strongPassword,
    passwordConfirm: strongPassword,
    birthDate: '1990-05-10',
    acceptTerms: true,
  });
}

/** Cada usuário usa a própria chave Gemini (D019): cadastra uma chave de teste para o usuário. */
export async function grantGeminiKey(userId: string, value = 'chave-gemini-usuario-abcdefghijklmnop') {
  const { getDb } = await import('../../server/db/client.js');
  const { setUserSecret } = await import('../../server/services/ai-access.js');
  await setUserSecret(getDb(), userId, 'GEMINI_API_KEY', value, null);
}
