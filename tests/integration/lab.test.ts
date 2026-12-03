import { beforeEach, describe, expect, it } from 'vitest';
import { freshDatabase, signupUser, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import { aiUsage } from '../../server/db/schema.js';
import { setUserRole } from '../../server/services/admin.js';
import {
  labGenerate,
  labListModels,
  labSetActiveModel,
  labYouTubeSearch,
} from '../../server/services/lab.js';
import { getActiveGeminiModel } from '../../server/services/settings.js';
import { parseIsoDuration } from '../../server/research/youtube.js';
import { getMigrationStatus } from '../../server/db/migrate.js';

let db: Db;
let adminId: string;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(async () => {
  db = (await freshDatabase()).db;
  const c = new TestClient();
  adminId = (await signupUser(c, 'adm@exemplo.com')).json.data.user.id;
  await setUserRole(db, 'adm@exemplo.com', 'admin');
  process.env.GEMINI_API_KEY = 'chave-gemini-teste-abcdefghijklmnop';
  process.env.YOUTUBE_API_KEY = 'chave-youtube-teste-abcdefghijklmnop';
  delete process.env.GEMINI_MODEL;
});

describe('laboratório Gemini', () => {
  it('lista apenas modelos com generateContent, valida e salva o modelo ativo', async () => {
    const fetchList = (async () =>
      json({
        models: [
          {
            name: 'models/modelo-a',
            displayName: 'Modelo A',
            supportedGenerationMethods: ['generateContent', 'countTokens'],
            inputTokenLimit: 1000,
          },
          {
            name: 'models/embedding-x',
            displayName: 'Embedding',
            supportedGenerationMethods: ['embedContent'],
          },
        ],
      })) as unknown as typeof fetch;
    const r = await labListModels(db, adminId, fetchList);
    expect(r.models.map((m) => m.id)).toEqual(['modelo-a']);
    expect(r.active).toEqual({ model: null, source: null });

    await expect(
      labSetActiveModel(db, adminId, 'embedding-x', (async () =>
        json({ supportedGenerationMethods: ['embedContent'] })) as unknown as typeof fetch),
    ).rejects.toMatchObject({
      code: 'model_cannot_generate',
    });
    await labSetActiveModel(db, adminId, 'modelo-a', (async () =>
      json({
        displayName: 'Modelo A',
        supportedGenerationMethods: ['generateContent'],
      })) as unknown as typeof fetch);
    expect(await getActiveGeminiModel(db)).toEqual({ model: 'modelo-a', source: 'painel' });
    process.env.GEMINI_MODEL = 'modelo-env';
    expect((await getActiveGeminiModel(db)).source).toBe('painel'); // painel tem prioridade
  });

  it('gera texto com o modelo ativo, ignora "pensamentos" e registra tokens', async () => {
    await labSetActiveModel(db, adminId, 'modelo-a', (async () =>
      json({ supportedGenerationMethods: ['generateContent'] })) as unknown as typeof fetch);
    let sentUrl = '';
    let sentBody: { generationConfig?: { maxOutputTokens?: number } } = {};
    const fetchGen = (async (url: string, init: RequestInit) => {
      sentUrl = url;
      sentBody = JSON.parse(String(init.body));
      return json({
        candidates: [
          {
            content: { parts: [{ text: 'pensando...', thought: true }, { text: 'Resposta final.' }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: {
          promptTokenCount: 12,
          candidatesTokenCount: 5,
          thoughtsTokenCount: 30,
          totalTokenCount: 47,
        },
      });
    }) as unknown as typeof fetch;
    const r = await labGenerate(db, adminId, { prompt: 'Olá', maxOutputTokens: 256 }, fetchGen);
    expect(r.text).toBe('Resposta final.');
    expect(sentUrl).toBe('https://generativelanguage.googleapis.com/v1beta/models/modelo-a:generateContent');
    expect(sentBody.generationConfig?.maxOutputTokens).toBe(256);
    const usage = await db.select().from(aiUsage);
    expect(usage.at(-1)).toMatchObject({
      provider: 'gemini',
      model: 'modelo-a',
      inputTokens: 12,
      outputTokens: 5,
      thoughtsTokens: 30,
      status: 'ok',
    });
  });

  it('sem modelo escolhido responde 409; chave inválida vira erro claro e é registrada', async () => {
    await expect(labGenerate(db, adminId, { prompt: 'x', maxOutputTokens: 64 })).rejects.toMatchObject({
      status: 409,
    });
    process.env.GEMINI_MODEL = 'modelo-env';
    await expect(
      labGenerate(db, adminId, { prompt: 'x', maxOutputTokens: 64 }, (async () =>
        json({}, 403)) as unknown as typeof fetch),
    ).rejects.toMatchObject({
      code: 'gemini_invalid_key',
    });
    expect((await db.select().from(aiUsage)).at(-1)).toMatchObject({
      status: 'error',
      errorCode: 'invalid_key',
    });
  });
});

describe('laboratório YouTube', () => {
  it('busca vídeos reais, completa com duração/incorporação e descarta IDs inválidos', async () => {
    const urls: string[] = [];
    const fetchYt = (async (url: string) => {
      urls.push(url);
      if (url.includes('/search?'))
        return json({ items: [{ id: { videoId: 'abcdefghijk' } }, { id: { videoId: 'inválido!!' } }] });
      return json({
        items: [
          {
            id: 'abcdefghijk',
            snippet: {
              title: 'Aula',
              channelTitle: 'Canal',
              publishedAt: '2025-01-02T00:00:00Z',
              thumbnails: { medium: { url: 'https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg' } },
            },
            contentDetails: { duration: 'PT1H2M3S' },
            status: { embeddable: true, privacyStatus: 'public' },
          },
        ],
      });
    }) as unknown as typeof fetch;
    const r = await labYouTubeSearch(
      db,
      adminId,
      { q: 'atos administrativos', maxResults: 5, embeddableOnly: true },
      fetchYt,
    );
    expect(r.results).toHaveLength(1);
    expect(r.results[0]).toMatchObject({
      videoId: 'abcdefghijk',
      durationSeconds: 3723,
      embeddable: true,
      url: 'https://www.youtube.com/watch?v=abcdefghijk',
    });
    expect(urls[0]).toContain('videoEmbeddable=true');
    expect(urls[0]).toContain('regionCode=BR');
    expect(urls[1]).toContain('id=abcdefghijk');
  });

  it('cota esgotada vira 429 e não vaza a chave na mensagem', async () => {
    const fetchQuota = (async () =>
      json({ error: { errors: [{ reason: 'quotaExceeded' }] } }, 403)) as unknown as typeof fetch;
    const err = await labYouTubeSearch(
      db,
      adminId,
      { q: 'xx', maxResults: 3, embeddableOnly: false },
      fetchQuota,
    ).catch((e) => e);
    expect(err.status).toBe(429);
    expect(String(err.message)).not.toContain('chave-youtube');
  });

  it('duração ISO 8601', () => {
    expect(parseIsoDuration('PT15M')).toBe(900);
    expect(parseIsoDuration('P1DT1S')).toBe(86401);
    expect(parseIsoDuration('xx')).toBeNull();
  });
});

describe('rotas do laboratório', () => {
  it('exigem admin e validam entrada', async () => {
    const user = new TestClient('10.9.0.1');
    await signupUser(user, 'comum@exemplo.com');
    expect((await user.call('GET', '/api/admin/lab/gemini/models')).status).toBe(403);
    expect((await user.call('POST', '/api/admin/lab/youtube/search', { q: 'abc' })).status).toBe(403);
    expect((await user.call('PUT', '/api/admin/settings/gemini-model', { model: 'x' })).status).toBe(403);
  });
});

describe('status de migrações', () => {
  it('banco migrado não tem pendências', async () => {
    const s = await getMigrationStatus(db);
    expect(s.pending).toEqual([]);
    expect(s.applied).toBe(s.expected);
  });
});
