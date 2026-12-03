import { beforeEach, describe, expect, it } from 'vitest';
import { freshDatabase, signupUser, strongPassword, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import { contests, profiles, users } from '../../server/db/schema.js';
import { DEFAULT_AVATAR } from '../../shared/domain/avatar.js';

let db: Db;
beforeEach(async () => {
  db = (await freshDatabase()).db;
});

const availability = { minutesByWeekday: [0, 120, 120, 90, 120, 60, 180] };

async function completeOnboarding(c: TestClient) {
  await c.call('PATCH', '/api/profile', {
    displayName: 'Lia',
    education: 'superior',
    experience: 'ja_estudei',
    interests: ['tribunais', 'fiscal'],
    goal: 'estabilidade',
    goalNote: null,
  });
  await c.call('PUT', '/api/profile/availability', availability);
  return c.call('POST', '/api/onboarding/complete');
}

describe('perfil e onboarding', () => {
  it('não conclui onboarding com etapas faltando', async () => {
    const c = new TestClient();
    await signupUser(c, 'lia@exemplo.com');
    const r = await c.call('POST', '/api/onboarding/complete');
    expect(r.status).toBe(422);
    expect(r.json.error.code).toBe('onboarding_incomplete');
  });

  it('persiste perfil, disponibilidade, avatar e preferências', async () => {
    const c = new TestClient();
    await signupUser(c, 'lia@exemplo.com');
    const done = await completeOnboarding(c);
    expect(done.status).toBe(200);
    expect(done.json.data.onboardingCompletedAt).toBeTruthy();
    await c.call('PUT', '/api/profile/avatar', {
      ...DEFAULT_AVATAR,
      skin: 'escura',
      hairColor: 'preto',
      primary: 'safira',
      item: 'livro',
    });
    expect((await c.call('PUT', '/api/profile/avatar', { skin: 'escura' })).status).toBe(422);
    await c.call('PUT', '/api/profile/preferences', {
      sound: false,
      motion: 'reduced',
      textSize: 'large',
      decorations: 'reduced',
    });
    const p = (await c.call('GET', '/api/profile')).json.data;
    expect(p.availability).toEqual(availability);
    expect(p.avatar).toMatchObject({ primary: 'safira', item: 'livro', hairColor: 'preto' });
    expect(p.preferences.motion).toBe('reduced');
    expect((await c.call('GET', '/api/auth/session')).json.data.user.onboardingCompleted).toBe(true);
  });

  it('rejeita disponibilidade acima de 12h/dia e fuso inválido', async () => {
    const c = new TestClient();
    await signupUser(c, 'lia@exemplo.com');
    expect(
      (await c.call('PUT', '/api/profile/availability', { minutesByWeekday: [0, 0, 0, 0, 0, 0, 900] }))
        .status,
    ).toBe(422);
    expect((await c.call('PATCH', '/api/profile', { timezone: 'Marte/Olimpo' })).status).toBe(422);
  });
});

describe('concursos e isolamento entre usuários (IDOR)', () => {
  it('usuário B não lê nem altera concurso de A', async () => {
    const a = new TestClient('10.0.0.1');
    const b = new TestClient('10.0.0.2');
    await signupUser(a, 'a@exemplo.com');
    await signupUser(b, 'b@exemplo.com');
    const created = await a.call('POST', '/api/contests', {
      agency: 'Tribunal Regional',
      positionName: 'Analista Judiciário',
      boardName: 'FCC',
      examDate: '2027-05-16',
      level: 'superior',
    });
    expect(created.status).toBe(201);
    expect(created.json.data.isPrimary).toBe(true);
    const { contestId, positionId } = created.json.data;

    expect((await b.call('GET', '/api/contests')).json.data).toEqual([]);
    expect((await b.call('POST', `/api/contests/positions/${positionId}/primary`)).status).toBe(404);
    expect((await b.call('POST', `/api/contests/${contestId}/archive`)).status).toBe(404);
    expect((await b.call('GET', '/api/dashboard')).json.data.primaryContest).toBeNull();
    // O corpo da requisição não consegue forjar o dono.
    await b.call('POST', '/api/contests', {
      agency: 'Órgão B',
      positionName: 'Cargo B',
      ownerId: 'qualquer',
    });
    const rows = await db.select().from(contests);
    const ids = (await db.select().from(users)).map((u) => u.id);
    expect(rows.every((r) => ids.includes(r.ownerId))).toBe(true);
    expect((await a.call('GET', '/api/contests')).json.data).toHaveLength(1);
  });

  it('valida data civil inexistente', async () => {
    const a = new TestClient();
    await signupUser(a, 'a@exemplo.com');
    const r = await a.call('POST', '/api/contests', {
      agency: 'Órgão',
      positionName: 'Cargo',
      examDate: '2027-02-30',
    });
    expect(r.status).toBe(422);
  });

  it('arquivar o concurso principal limpa o concurso ativo', async () => {
    const a = new TestClient();
    await signupUser(a, 'a@exemplo.com');
    const c = (await a.call('POST', '/api/contests', { agency: 'Órgão', positionName: 'Cargo' })).json.data;
    const list = (await a.call('POST', `/api/contests/${c.contestId}/archive`)).json.data;
    expect(list[0].status).toBe('archived');
    expect(list[0].isPrimary).toBe(false);
  });
});

describe('Central da Jornada', () => {
  it('usuário novo recebe estados vazios, sem números fictícios', async () => {
    const c = new TestClient();
    await signupUser(c, 'novo@exemplo.com', 'Novato');
    const d = (await c.call('GET', '/api/dashboard')).json.data;
    expect(d.hero).toMatchObject({ xp: 0, level: 1, coins: null, crystals: null, displayName: 'Novato' });
    expect(d.primaryContest).toBeNull();
    expect(d.performance).toEqual({
      accuracy: null,
      lessonsCompleted: null,
      syllabusCoverage: null,
      last7Days: null,
    });
    expect(d.hero.stats).toEqual({ daysOnJourney: 1, contests: 0, weeklyMinutes: null, achievements: 0 });
    expect(d.achievements).toEqual([]);
    expect(d.setupMissions.find((m: { id: string }) => m.id === 'edital').available).toBe(false);
  });

  it('calcula dias até a prova pela data civil', async () => {
    const c = new TestClient();
    await signupUser(c, 'x@exemplo.com');
    await c.call('POST', '/api/contests', { agency: 'Órgão', positionName: 'Cargo', examDate: '2099-01-01' });
    const d = (await c.call('GET', '/api/dashboard')).json.data;
    expect(d.primaryContest.daysUntilExam).toBeGreaterThan(0);
  });
});

describe('privacidade (RF17)', () => {
  it('exporta dados sem hash de senha e exclui a conta com confirmação', async () => {
    const c = new TestClient();
    await signupUser(c, 'priv@exemplo.com');
    await c.call('POST', '/api/contests', { agency: 'Órgão', positionName: 'Cargo' });
    const exp = await c.call('GET', '/api/account/export');
    expect(exp.status).toBe(200);
    const text = JSON.stringify(exp.json.data);
    expect(text).not.toMatch(/scrypt\$|password|token_hash|tokenHash/i);

    expect(
      (await c.call('DELETE', '/api/account', { password: 'errada', confirmation: 'EXCLUIR' })).status,
    ).toBe(403);
    expect(
      (await c.call('DELETE', '/api/account', { password: strongPassword, confirmation: 'sim' })).status,
    ).toBe(422);
    const del = await c.call('DELETE', '/api/account', { password: strongPassword, confirmation: 'EXCLUIR' });
    expect(del.status).toBe(200);
    expect(await db.select().from(users)).toHaveLength(0);
    expect(await db.select().from(contests)).toHaveLength(0);
    expect((await c.call('GET', '/api/profile')).status).toBe(401);
  });
});

describe('RBAC administrativo', () => {
  it('somente admin acessa /api/admin/overview; papel concedido apenas pelo serviço de operador', async () => {
    const { setUserRole } = await import('../../server/services/admin.js');
    const c = new TestClient();
    await signupUser(c, 'Dono@Exemplo.com');
    expect((await c.call('GET', '/api/auth/session')).json.data.user.role).toBe('user');
    expect((await c.call('GET', '/api/admin/overview')).status).toBe(403);
    // Tentar se autopromover pelo perfil não tem efeito.
    await c.call('PATCH', '/api/profile', { role: 'admin' });
    expect((await c.call('GET', '/api/admin/overview')).status).toBe(403);

    await setUserRole(db, 'dono@exemplo.com', 'admin');
    expect((await c.call('GET', '/api/auth/session')).json.data.user.role).toBe('admin');
    const ov = await c.call('GET', '/api/admin/overview');
    expect(ov.status).toBe(200);
    expect(ov.json.data.counts).toMatchObject({ users: 1, admins: 1 });
    expect(JSON.stringify(ov.json.data)).not.toMatch(/@exemplo\.com/);

    await expect(setUserRole(db, 'ninguem@exemplo.com', 'admin')).rejects.toThrow(/Cadastre-se/);
    await setUserRole(db, 'dono@exemplo.com', 'user');
    expect((await c.call('GET', '/api/admin/overview')).status).toBe(403);
  });
});

describe('central de configuração (admin)', () => {
  it('expõe somente o estado das variáveis, nunca os valores secretos', async () => {
    const { setUserRole } = await import('../../server/services/admin.js');
    process.env.GEMINI_API_KEY = 'chave-super-secreta-de-teste-1234567890';
    process.env.GEMINI_MODEL = 'modelo-de-teste';
    try {
      const c = new TestClient();
      await signupUser(c, 'cfg@exemplo.com');
      expect((await c.call('GET', '/api/admin/config')).status).toBe(403);
      expect((await c.call('POST', '/api/admin/config/test/database')).status).toBe(403);
      await setUserRole(db, 'cfg@exemplo.com', 'admin');
      const r = await c.call('GET', '/api/admin/config');
      expect(r.status).toBe(200);
      const text = JSON.stringify(r.json.data);
      expect(text).not.toContain('chave-super-secreta');
      expect(text).not.toContain('test-secret-only-for-automated-tests');
      const gemini = r.json.data.groups.find((g: { id: string }) => g.id === 'gemini');
      expect(gemini.vars.find((v: { name: string }) => v.name === 'GEMINI_API_KEY').status).toBe(
        'configured',
      );
      expect(gemini.vars.find((v: { name: string }) => v.name === 'GEMINI_MODEL').value).toBe(
        'modelo-de-teste',
      );
      const t = await c.call('POST', '/api/admin/config/test/database');
      expect(t.json.data.ok).toBe(true);
      expect((await c.call('POST', '/api/admin/config/test/outro')).status).toBe(404);
    } finally {
      delete process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_MODEL;
    }
  });

  it('teste do Gemini: valida a chave sem modelo e faz geração mínima com modelo', async () => {
    const { testGemini } = await import('../../server/services/system-config.js');
    const key = 'chave-de-teste-abcdefghijklmnop';
    const calls: Array<{ url: string; headers: Record<string, string> }> = [];
    const okFetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string> });
      if (url.includes(':generateContent'))
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'OK' }] }, finishReason: 'STOP' }],
            modelVersion: 'modelo-x',
          }),
        );
      return new Response(
        JSON.stringify({
          models: [{ name: 'models/modelo-x', supportedGenerationMethods: ['generateContent'] }],
        }),
      );
    }) as unknown as typeof fetch;

    const semModelo = await testGemini(okFetch, null, key);
    expect(semModelo.ok).toBe(true);
    expect(semModelo.message).toMatch(/Chave válida: 1 modelo/);
    expect(calls[0]!.url).toContain('/v1beta/models');
    expect(calls[0]!.url).not.toContain('chave');
    expect(calls[0]!.headers['x-goog-api-key']).toBe(key);

    const comModelo = await testGemini(okFetch, 'modelo-x', key);
    expect(comModelo).toMatchObject({ ok: true });
    expect(comModelo.message).toMatch(/modelo-x respondeu/);
    expect(calls.at(-1)!.url).toContain('models/modelo-x:generateContent');

    const bad = await testGemini(
      (async () => new Response('{}', { status: 403 })) as unknown as typeof fetch,
      'modelo-x',
      key,
    );
    expect(bad).toMatchObject({ ok: false, message: 'Chave da Gemini inválida ou sem permissão.' });
    const notFound = await testGemini(
      (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch,
      'modelo-y',
      key,
    );
    expect(notFound.message).toMatch(/Modelo não encontrado/);
    expect((await testGemini(okFetch, '../../etc', key)).ok).toBe(false);
    expect((await testGemini(okFetch, null, null)).message).toMatch(/não configurada/);
  });
});

describe('avatar no formato antigo (v0.1)', () => {
  it('é convertido para o formato novo na leitura', async () => {
    const c = new TestClient();
    await signupUser(c, 'antigo@exemplo.com');
    await db
      .update(profiles)
      .set({ avatarJson: JSON.stringify({ skin: 'escura', hair: 'ruivo', cape: 'ametista' }) });
    const p = (await c.call('GET', '/api/profile')).json.data;
    expect(p.avatar).toMatchObject({
      skin: 'escura',
      hairColor: 'ruivo',
      primary: 'ametista',
      cape: true,
      outfit: 'cavaleiro',
    });
  });
});

describe('foto de perfil e campos extras', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  async function upload(c: TestClient, bytes: Uint8Array, type: string) {
    const { handleApiRequest } = await import('../../server/http/router.js');
    const res = await handleApiRequest(
      new Request('http://localhost:5173/api/profile/photo', {
        method: 'PUT',
        headers: {
          origin: 'http://localhost:5173',
          'x-cl-request': '1',
          'content-type': type,
          cookie: c.cookie,
          'x-forwarded-for': '10.7.0.1',
        },
        body: bytes as unknown as BodyInit,
      }),
    );
    return res.status;
  }
  it('aceita só imagem real, serve apenas ao dono e remove', async () => {
    const a = new TestClient('10.7.0.1');
    const b = new TestClient('10.7.0.2');
    await signupUser(a, 'foto@exemplo.com');
    await signupUser(b, 'outro@exemplo.com');
    expect(await upload(a, new TextEncoder().encode('<svg onload=alert(1)>'), 'image/png')).toBe(415);
    expect(await upload(a, png, 'image/jpeg')).toBe(415); // tipo declarado diferente do real
    expect(await upload(a, new Uint8Array(400 * 1024 + 1).fill(0xff), 'image/jpeg')).toBe(413);
    expect(await upload(a, png, 'image/png')).toBe(200);

    const pa = (await a.call('GET', '/api/profile')).json.data;
    expect(pa.photoUpdatedAt).toBeTruthy();
    expect(pa.avatarDisplay).toBe('photo');
    const { handleApiRequest } = await import('../../server/http/router.js');
    const get = await handleApiRequest(
      new Request('http://localhost:5173/api/profile/photo', { headers: { cookie: a.cookie } }),
    );
    expect(get.status).toBe(200);
    expect(get.headers.get('content-type')).toBe('image/png');
    expect(get.headers.get('x-content-type-options')).toBe('nosniff');
    // B só enxerga a própria (inexistente) foto: não há como pedir a de A.
    expect((await b.call('GET', '/api/profile/photo')).status).toBe(404);
    expect((await b.call('PATCH', '/api/profile', { avatarDisplay: 'photo' })).status).toBe(422);

    const del = await a.call('DELETE', '/api/profile/photo');
    expect(del.json.data).toMatchObject({ photoUpdatedAt: null, avatarDisplay: 'avatar' });
  });

  it('salva campos extras do perfil com validação', async () => {
    const c = new TestClient();
    await signupUser(c, 'extra@exemplo.com');
    const r = await c.call('PATCH', '/api/profile', {
      fullName: 'Vinicius Souza',
      bio: 'Rumo à aprovação.',
      city: 'São Paulo',
      state: 'SP',
      occupation: 'Analista de dados',
      studyField: 'Engenharia de Computação',
    });
    expect(r.status).toBe(200);
    expect(r.json.data).toMatchObject({
      fullName: 'Vinicius Souza',
      state: 'SP',
      studyField: 'Engenharia de Computação',
    });
    expect((await c.call('PATCH', '/api/profile', { state: 'XX' })).status).toBe(422);
    expect((await c.call('PATCH', '/api/profile', { bio: 'a'.repeat(281) })).status).toBe(422);
  });
});
