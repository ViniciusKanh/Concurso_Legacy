import { beforeEach, describe, expect, it } from 'vitest';
import { freshDatabase, signupUser, TestClient } from './helpers.js';
import { DEFAULT_APPEARANCE } from '../../shared/schemas/appearance.js';

beforeEach(async () => {
  await freshDatabase();
});

const inv = { ...DEFAULT_APPEARANCE, theme: 'investigacao', density: 'compact', fontScale: 'large' } as const;

describe('aparência por conta (D022)', () => {
  it('exige sessão', async () => {
    expect((await new TestClient().call('PATCH', '/api/profile/appearance', inv)).status).toBe(401);
  });

  it('salva, devolve o perfil atualizado e mantém as demais preferências', async () => {
    const c = new TestClient();
    await signupUser(c, 'tema@exemplo.com');
    const before = (await c.call('GET', '/api/profile')).json.data.preferences;
    expect(before.appearance).toEqual(DEFAULT_APPEARANCE);
    const r = await c.call('PATCH', '/api/profile/appearance', inv);
    expect(r.status).toBe(200);
    expect(r.json.data.preferences.appearance).toEqual(inv);
    const after = (await c.call('GET', '/api/profile')).json.data.preferences;
    expect(after.appearance).toEqual(inv);
    expect(after.studyStart).toBe(before.studyStart);
    expect(after.motion).toBe(before.motion);
  });

  it('PUT de preferências gerais não desfaz o tema salvo', async () => {
    const c = new TestClient();
    await signupUser(c, 'tema2@exemplo.com');
    await c.call('PATCH', '/api/profile/appearance', inv);
    const stale = {
      sound: false,
      motion: 'system',
      textSize: 'normal',
      decorations: 'full',
      studyStart: '07:30',
      appearance: DEFAULT_APPEARANCE,
    };
    const r = await c.call('PUT', '/api/profile/preferences', stale);
    expect(r.status).toBe(200);
    expect(r.json.data.preferences.studyStart).toBe('07:30');
    expect(r.json.data.preferences.appearance.theme).toBe('investigacao');
  });

  it('rejeita valores fora do schema (422) sem alterar o salvo', async () => {
    const c = new TestClient();
    await signupUser(c, 'tema3@exemplo.com');
    await c.call('PATCH', '/api/profile/appearance', inv);
    for (const bad of [
      { ...inv, theme: 'fbi' },
      { ...inv, volume: 500 },
      { ...inv, extra: true },
      { theme: 'investigacao' },
    ]) {
      expect((await c.call('PATCH', '/api/profile/appearance', bad)).status).toBe(422);
    }
    expect((await c.call('GET', '/api/profile')).json.data.preferences.appearance).toEqual(inv);
  });

  it('isola contas: o tema de uma não afeta a outra', async () => {
    const a = new TestClient();
    const b = new TestClient();
    await signupUser(a, 'conta-a@exemplo.com');
    await signupUser(b, 'conta-b@exemplo.com');
    await a.call('PATCH', '/api/profile/appearance', inv);
    expect((await b.call('GET', '/api/profile')).json.data.preferences.appearance).toEqual(
      DEFAULT_APPEARANCE,
    );
    expect((await a.call('GET', '/api/profile')).json.data.preferences.appearance.theme).toBe('investigacao');
  });
});
