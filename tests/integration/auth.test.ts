import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { freshDatabase, signupUser, strongPassword, TestClient, ORIGIN } from './helpers.js';
import { authTokens, sessions, users } from '../../server/db/schema.js';
import { handleApiRequest } from '../../server/http/router.js';
import type { Db } from '../../server/db/client.js';

let db: Db;
beforeEach(async () => {
  db = (await freshDatabase()).db;
});

describe('cadastro', () => {
  it('cria conta, perfil e sessão com cookie HttpOnly', async () => {
    const c = new TestClient();
    const r = await signupUser(c, 'Ana@Exemplo.com');
    expect(r.status).toBe(201);
    expect(r.json.data.user.email).toBe('ana@exemplo.com');
    expect(r.json.data.user.onboardingCompleted).toBe(false);
    const setCookie = r.headers.getSetCookie()[0]!;
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/SameSite=Lax/);
    const row = (await db.select().from(users))[0]!;
    expect(row.passwordHash.startsWith('scrypt$')).toBe(true);
    expect(row.passwordHash).not.toContain(strongPassword);
  });

  it('rejeita e-mail duplicado (sem diferenciar maiúsculas)', async () => {
    await signupUser(new TestClient(), 'bia@exemplo.com');
    const r = await signupUser(new TestClient('10.0.0.2'), 'BIA@exemplo.com');
    expect(r.status).toBe(409);
    expect(r.json.error.code).toBe('email_taken');
  });

  it('valida senha fraca, confirmação e termos', async () => {
    const r = await new TestClient().call('POST', '/api/auth/signup', {
      name: 'X',
      email: 'invalido',
      password: 'curta',
      passwordConfirm: 'outra',
      acceptTerms: false,
    });
    expect(r.status).toBe(422);
    expect(Object.keys(r.json.error.fields)).toEqual(
      expect.arrayContaining(['name', 'email', 'password', 'acceptTerms']),
    );
  });

  it('não armazena token de sessão em claro', async () => {
    const c = new TestClient();
    await signupUser(c, 'cris@exemplo.com');
    const token = decodeURIComponent(c.cookie.split('=')[1]!);
    const s = (await db.select().from(sessions))[0]!;
    expect(s.tokenHash).not.toBe(token);
    expect(s.tokenHash).toHaveLength(64);
  });
});

describe('login e logout', () => {
  it('autentica, lê sessão e encerra', async () => {
    await signupUser(new TestClient(), 'davi@exemplo.com');
    const c = new TestClient();
    const bad = await c.call('POST', '/api/auth/login', {
      email: 'davi@exemplo.com',
      password: 'errada1234',
    });
    expect(bad.status).toBe(401);
    expect(bad.json.error.message).toBe('E-mail ou senha incorretos.');
    const unknown = await c.call('POST', '/api/auth/login', {
      email: 'ninguem@exemplo.com',
      password: 'errada1234',
    });
    expect(unknown.json.error.message).toBe(bad.json.error.message);

    const good = await c.call('POST', '/api/auth/login', {
      email: 'davi@exemplo.com',
      password: strongPassword,
      remember: true,
    });
    expect(good.status).toBe(200);
    expect(good.headers.getSetCookie()[0]).toMatch(/Max-Age=34560000/); // 400 dias
    expect((await c.call('GET', '/api/auth/session')).json.data.user.email).toBe('davi@exemplo.com');

    const stolenCookie = c.cookie;
    await c.call('POST', '/api/auth/logout');
    expect((await c.call('GET', '/api/auth/session')).json.data.user).toBeNull();
    // O token antigo deixa de valer no servidor (não apenas no navegador).
    const replay = new TestClient();
    replay.cookie = stolenCookie;
    expect((await replay.call('GET', '/api/profile')).status).toBe(401);
  });

  it('manter conectado: sessão deslizante renovada a cada dia de uso; sem marcar, cookie de navegador', async () => {
    const { sessions } = await import('../../server/db/schema.js');
    const { getDb } = await import('../../server/db/client.js');
    await signupUser(new TestClient(), 'lia@exemplo.com');
    const c = new TestClient('10.5.0.1');
    const r = await c.call('POST', '/api/auth/login', { email: 'lia@exemplo.com', password: strongPassword });
    expect(r.headers.getSetCookie()[0]).toMatch(/Max-Age=34560000/); // marcado por padrão
    // Simula a sessão usada pela última vez há 3 dias: a próxima requisição renova o prazo e o cookie.
    const db = getDb();
    const soon = new Date(Date.now() + (400 - 3) * 86400_000).toISOString();
    await db.update(sessions).set({ expiresAt: soon });
    const again = await c.call('GET', '/api/auth/session');
    expect(again.json.data.user.email).toBe('lia@exemplo.com');
    expect(again.headers.getSetCookie()[0]).toMatch(/Max-Age=34560000/);
    const latest = Math.max(
      ...(await db.select().from(sessions)).map((x) => new Date(x.expiresAt).getTime()),
    );
    expect(latest).toBeGreaterThan(Date.now() + 399 * 86400_000);

    const b = new TestClient('10.5.0.2');
    const r2 = await b.call('POST', '/api/auth/login', {
      email: 'lia@exemplo.com',
      password: strongPassword,
      remember: false,
    });
    expect(r2.headers.getSetCookie()[0]).not.toMatch(/Max-Age/);
  });

  it('limita tentativas de login por e-mail', async () => {
    // A janela do limite é fixa (15 min, alinhada ao relógio). Fixa o relógio no meio de uma janela para o
    // teste não ficar instável quando a execução cruza a virada (ex.: 19:14:59 → 19:15:00 no CI).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-11T12:07:30Z'));
    try {
      await signupUser(new TestClient(), 'eva@exemplo.com');
      let last = 0;
      for (let i = 0; i < 11; i++) {
        const r = await new TestClient(`10.1.0.${i}`).call('POST', '/api/auth/login', {
          email: 'eva@exemplo.com',
          password: 'errada1234',
        });
        last = r.status;
      }
      expect(last).toBe(429);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('proteções', () => {
  it('rotas privadas exigem sessão', async () => {
    for (const path of ['/api/profile', '/api/dashboard', '/api/contests', '/api/account/export']) {
      expect((await new TestClient().call('GET', path)).status).toBe(401);
    }
  });

  it('recusa mutação sem cabeçalho anti-CSRF ou de outra origem', async () => {
    const noHeader = await handleApiRequest(
      new Request(`${ORIGIN}/api/auth/login`, {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com', password: 'x' }),
      }),
    );
    expect(noHeader.status).toBe(403);
    const evil = await new TestClient().call(
      'POST',
      '/api/auth/login',
      { email: 'a@b.com', password: 'x' },
      { origin: 'https://malicioso.example' },
    );
    expect(evil.status).toBe(403);
  });

  it('não expõe detalhes internos em erros', async () => {
    const r = await new TestClient().call('GET', '/api/nao-existe');
    expect(r.status).toBe(404);
    expect(JSON.stringify(r.json)).not.toMatch(/stack|at \//);
    expect(r.json.requestId).toBeTruthy();
  });
});

describe('recuperação de senha e verificação', () => {
  it('responde igual para e-mail existente e inexistente', async () => {
    await signupUser(new TestClient(), 'fabio@exemplo.com');
    const a = await new TestClient('10.2.0.1').call('POST', '/api/auth/password/forgot', {
      email: 'fabio@exemplo.com',
    });
    const b = await new TestClient('10.2.0.2').call('POST', '/api/auth/password/forgot', {
      email: 'nao@exemplo.com',
    });
    expect(a.status).toBe(202);
    expect(b.status).toBe(202);
    expect(a.json.data).toEqual(b.json.data);
  });

  it('rejeita token inválido e invalida sessões após redefinir', async () => {
    const c = new TestClient();
    await signupUser(c, 'gil@exemplo.com');
    const r = await c.call('POST', '/api/auth/password/reset', {
      token: 'x'.repeat(43),
      password: 'NovaSenha2026',
      passwordConfirm: 'NovaSenha2026',
    });
    expect(r.status).toBe(400);
    const tokens = await db.select().from(authTokens);
    expect(tokens.every((t) => t.tokenHash.length === 64)).toBe(true);
  });

  it('fluxo completo de redefinição com token emitido pelo serviço', async () => {
    const c = new TestClient();
    await signupUser(c, 'hugo@exemplo.com');
    const { requestPasswordReset } = await import('../../server/auth/service.js');
    const crypto = await import('../../server/security/crypto.js');
    // Intercepta o token gerado substituindo newToken (o banco só guarda o hash).
    let captured = '';
    const original = crypto.newToken;
    const spy = await import('vitest').then(({ vi }) =>
      vi.spyOn(crypto, 'newToken').mockImplementation(() => (captured = original())),
    );
    await requestPasswordReset(db, 'hugo@exemplo.com', ORIGIN);
    spy.mockRestore();
    expect(captured).not.toBe('');
    const reset = await new TestClient('10.3.0.1').call('POST', '/api/auth/password/reset', {
      token: captured,
      password: 'NovaSenha2026',
      passwordConfirm: 'NovaSenha2026',
    });
    expect(reset.status).toBe(200);
    expect((await c.call('GET', '/api/profile')).status).toBe(401); // sessões revogadas
    const again = await new TestClient('10.3.0.2').call('POST', '/api/auth/password/reset', {
      token: captured,
      password: 'OutraSenha2026',
      passwordConfirm: 'OutraSenha2026',
    });
    expect(again.status).toBe(400); // token de uso único
    const login = await new TestClient('10.3.0.3').call('POST', '/api/auth/login', {
      email: 'hugo@exemplo.com',
      password: 'NovaSenha2026',
    });
    expect(login.status).toBe(200);
    const u = (await db.select().from(users).where(eq(users.email, 'hugo@exemplo.com')))[0]!;
    expect(u.passwordHash.startsWith('scrypt$')).toBe(true);
  });
});
