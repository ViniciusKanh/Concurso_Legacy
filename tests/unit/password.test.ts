import { describe, expect, it } from 'vitest';
import { hashPassword, needsRehash, verifyPassword } from '../../server/auth/password.js';

describe('hash de senha (scrypt)', () => {
  it('verifica corretamente e usa sal aleatório', async () => {
    const h1 = await hashPassword('Senha forte 123');
    const h2 = await hashPassword('Senha forte 123');
    expect(h1).not.toBe(h2);
    expect(await verifyPassword('Senha forte 123', h1)).toBe(true);
    expect(await verifyPassword('senha forte 123', h1)).toBe(false);
    expect(needsRehash(h1)).toBe(false);
  });
  it('recusa formatos desconhecidos e detecta parâmetros fracos', async () => {
    expect(await verifyPassword('x', 'md5$abc')).toBe(false);
    const weak = await hashPassword('abc', { N: 1024, r: 8, p: 1, keylen: 64 });
    expect(await verifyPassword('abc', weak)).toBe(true);
    expect(needsRehash(weak)).toBe(true);
  });
});
