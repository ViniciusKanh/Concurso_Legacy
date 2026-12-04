import { beforeEach, describe, expect, it } from 'vitest';
import { freshDatabase, signupUser, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import { appSecrets, auditEvents } from '../../server/db/schema.js';
import { setUserRole } from '../../server/services/admin.js';
import { getSecretValue } from '../../server/services/secrets-store.js';
import { decryptSecret, encryptSecret } from '../../server/security/secrets.js';

let db: Db;
const KEY = 'AIzaSy-chave-de-teste-super-secreta-9876';

beforeEach(async () => {
  db = (await freshDatabase()).db;
  delete process.env.GEMINI_API_KEY;
  delete process.env.SECRETS_ENCRYPTION_KEY;
});

describe('cifra de segredos', () => {
  it('AES-GCM com IV aleatório e detecção de adulteração', () => {
    const a = encryptSecret('valor-secreto-123');
    const b = encryptSecret('valor-secreto-123');
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(decryptSecret(a)).toBe('valor-secreto-123');
    const tampered = { ...a, ciphertext: Buffer.from('xxxxxxxxxxxxxxxxx').toString('base64') };
    expect(decryptSecret(tampered)).toBeNull();
  });

  it('chave dedicada é usada quando definida e a troca torna o valor ilegível', () => {
    process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const enc = encryptSecret('abc-123-def');
    expect(enc.keySource).toBe('dedicated');
    process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    expect(decryptSecret(enc)).toBeNull();
    delete process.env.SECRETS_ENCRYPTION_KEY;
  });
});

describe('rotas de segredos (admin)', () => {
  it('salva cifrado, nunca devolve o valor, tem prioridade sobre o .env e pode ser removido', async () => {
    const c = new TestClient();
    await signupUser(c, 'adm@exemplo.com');
    expect((await c.call('PUT', '/api/admin/secrets/GEMINI_API_KEY', { value: KEY })).status).toBe(403);
    await setUserRole(db, 'adm@exemplo.com', 'admin');

    expect((await c.call('PUT', '/api/admin/secrets/TURSO_AUTH_TOKEN', { value: KEY })).status).toBe(404);
    expect((await c.call('PUT', '/api/admin/secrets/GEMINI_API_KEY', { value: 'curta' })).status).toBe(422);
    // Espaços são removidos (senha de app do Gmail vem em grupos de 4); caracteres invisíveis são recusados.
    expect(
      (await c.call('PUT', '/api/admin/secrets/GEMINI_API_KEY', { value: 'com\u0007controle1234567' }))
        .status,
    ).toBe(422);
    expect(
      (await c.call('PUT', '/api/admin/secrets/GMAIL_APP_PASSWORD', { value: 'abcd efgh ijkl mnop' })).json
        .data.last4,
    ).toBe('mnop');

    process.env.GEMINI_API_KEY = 'chave-do-env-0000000000';
    const put = await c.call('PUT', '/api/admin/secrets/GEMINI_API_KEY', { value: KEY });
    expect(put.status).toBe(200);
    expect(put.json.data).toMatchObject({ source: 'painel', last4: '9876', readable: true });
    expect(JSON.stringify(put.json)).not.toContain('super-secreta');

    const row = (await db.select().from(appSecrets))[0]!;
    expect(row.ciphertext).not.toContain('super-secreta');
    expect(await getSecretValue(db, 'GEMINI_API_KEY')).toBe(KEY);

    const cfg = await c.call('GET', '/api/admin/config');
    expect(JSON.stringify(cfg.json)).not.toContain('super-secreta');
    expect(JSON.stringify(cfg.json)).not.toContain('chave-do-env');
    expect(cfg.json.data.secrets.find((s: { name: string }) => s.name === 'GEMINI_API_KEY').source).toBe(
      'painel',
    );

    const audits = await db.select().from(auditEvents);
    expect(JSON.stringify(audits)).not.toContain('9876');

    const del = await c.call('DELETE', '/api/admin/secrets/GEMINI_API_KEY');
    expect(del.json.data.source).toBe('env');
    expect(await getSecretValue(db, 'GEMINI_API_KEY')).toBe('chave-do-env-0000000000');
    delete process.env.GEMINI_API_KEY;
  });
});

describe('recifragem para outro ambiente', () => {
  it('migra da chave derivada para a dedicada; outro AUTH_SECRET passa a ler', async () => {
    const { setSecret, rekeySecrets } = await import('../../server/services/secrets-store.js');
    const { resetEnvCache } = await import('../../server/env.js');
    const c = new TestClient('10.0.0.42');
    const uid = (await signupUser(c, 'rekey@exemplo.com')).json.data.user.id;
    await setSecret(db, 'GEMINI_API_KEY', KEY, uid);
    expect((await db.select().from(appSecrets))[0]!.keySource).toBe('derived');

    process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    expect(await getSecretValue(db, 'GEMINI_API_KEY')).toBe(KEY); // ainda lê a linha derivada
    const r = await rekeySecrets(db);
    expect(r).toEqual({ migrated: ['GEMINI_API_KEY'], unreadable: [] });
    expect((await db.select().from(appSecrets))[0]!.keySource).toBe('dedicated');

    const old = process.env.AUTH_SECRET;
    process.env.AUTH_SECRET = 'outro-segredo-de-producao-com-mais-de-32-caracteres';
    resetEnvCache();
    try {
      expect(await getSecretValue(db, 'GEMINI_API_KEY')).toBe(KEY);
    } finally {
      process.env.AUTH_SECRET = old;
      resetEnvCache();
    }
  });
});
