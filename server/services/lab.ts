import type { Db } from '../db/client.js';
import { HttpError } from '../http/errors.js';
import { GeminiError, generateText, getModel, listGenerativeModels, recommendedModel } from '../ai/gemini.js';
import { searchVideos, YouTubeError } from '../research/youtube.js';
import { deleteSetting, getActiveGeminiModel, setSetting } from './settings.js';
import { recordUsage } from './usage.js';
import { getSecretValue } from './secrets-store.js';

function toHttp(e: unknown): never {
  if (e instanceof GeminiError || e instanceof YouTubeError) {
    const status =
      e.code === 'not_configured' ? 409 : e.code === 'rate_limited' || e.code === 'quota' ? 429 : 502;
    throw new HttpError(status, `${e instanceof GeminiError ? 'gemini' : 'youtube'}_${e.code}`, e.message);
  }
  throw e;
}

export async function labListModels(db: Db, userId: string, fetchImpl: typeof fetch = fetch) {
  const start = Date.now();
  try {
    const models = await listGenerativeModels(await getSecretValue(db, 'GEMINI_API_KEY'), fetchImpl);
    await recordUsage(db, {
      userId,
      provider: 'gemini',
      operation: 'models.list',
      status: 'ok',
      latencyMs: Date.now() - start,
    });
    return { models, active: await getActiveGeminiModel(db), recommended: recommendedModel(models) };
  } catch (e) {
    await recordUsage(db, {
      userId,
      provider: 'gemini',
      operation: 'models.list',
      status: 'error',
      errorCode: e instanceof GeminiError ? e.code : 'internal',
      latencyMs: Date.now() - start,
    });
    toHttp(e);
  }
}

/** Valida o modelo na própria API antes de salvá-lo como ativo (vale para dev, preview e produção do banco atual). */
export async function labSetActiveModel(
  db: Db,
  userId: string,
  model: string,
  fetchImpl: typeof fetch = fetch,
) {
  try {
    const info = await getModel(await getSecretValue(db, 'GEMINI_API_KEY'), model, fetchImpl);
    if (!info.canGenerate)
      throw new HttpError(
        422,
        'model_cannot_generate',
        'Este modelo não suporta geração de conteúdo (generateContent).',
      );
    await setSetting(db, 'gemini.model', model, userId);
    return { active: await getActiveGeminiModel(db), model: info };
  } catch (e) {
    toHttp(e);
  }
}

/** Define (ou limpa, com null) o modelo reserva, validando na API que ele gera conteúdo. */
export async function labSetFallbackModel(
  db: Db,
  userId: string,
  model: string | null,
  fetchImpl: typeof fetch = fetch,
) {
  if (!model) {
    await deleteSetting(db, 'gemini.fallbackModel', userId);
    return { fallback: null };
  }
  try {
    const info = await getModel(await getSecretValue(db, 'GEMINI_API_KEY'), model, fetchImpl);
    if (!info.canGenerate)
      throw new HttpError(
        422,
        'model_cannot_generate',
        'Este modelo não suporta geração de conteúdo (generateContent).',
      );
    await setSetting(db, 'gemini.fallbackModel', model, userId);
    return { fallback: model };
  } catch (e) {
    toHttp(e);
  }
}

export async function labGenerate(
  db: Db,
  userId: string,
  input: { prompt: string; model?: string; maxOutputTokens: number },
  fetchImpl: typeof fetch = fetch,
) {
  const active = await getActiveGeminiModel(db);
  const model = input.model ?? active.model;
  if (!model)
    throw new HttpError(
      409,
      'gemini_model_missing',
      'Nenhum modelo escolhido. Carregue a lista e defina o modelo ativo.',
    );
  const start = Date.now();
  try {
    const r = await generateText(
      await getSecretValue(db, 'GEMINI_API_KEY'),
      model,
      input.prompt,
      input.maxOutputTokens,
      fetchImpl,
    );
    const latencyMs = Date.now() - start;
    await recordUsage(db, {
      userId,
      provider: 'gemini',
      operation: 'generateContent.lab',
      model,
      inputTokens: r.usage.promptTokens,
      outputTokens: r.usage.outputTokens,
      thoughtsTokens: r.usage.thoughtsTokens,
      status: 'ok',
      latencyMs,
    });
    return { ...r, latencyMs };
  } catch (e) {
    await recordUsage(db, {
      userId,
      provider: 'gemini',
      operation: 'generateContent.lab',
      model,
      status: 'error',
      errorCode: e instanceof GeminiError ? e.code : 'internal',
      latencyMs: Date.now() - start,
    });
    toHttp(e);
  }
}

export async function labYouTubeSearch(
  db: Db,
  userId: string,
  input: { q: string; maxResults: number; embeddableOnly: boolean },
  fetchImpl: typeof fetch = fetch,
) {
  const start = Date.now();
  try {
    const r = await searchVideos(await getSecretValue(db, 'YOUTUBE_API_KEY'), input.q, input, fetchImpl);
    const latencyMs = Date.now() - start;
    await recordUsage(db, {
      userId,
      provider: 'youtube',
      operation: 'search+videos.lab',
      status: 'ok',
      latencyMs,
    });
    return { ...r, latencyMs };
  } catch (e) {
    await recordUsage(db, {
      userId,
      provider: 'youtube',
      operation: 'search+videos.lab',
      status: 'error',
      errorCode: e instanceof YouTubeError ? e.code : 'internal',
      latencyMs: Date.now() - start,
    });
    toHttp(e);
  }
}
