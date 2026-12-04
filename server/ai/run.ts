/**
 * Execução comum das chamadas ao Gemini no servidor: modelo ativo + reserva, chave do cofre,
 * registro de consumo (ai_usage) e erros padronizados. Usado pelos serviços especializados.
 */
import type { Db } from '../db/client.js';
import { HttpError } from '../http/errors.js';
import { getSecretValue } from '../services/secrets-store.js';
import { getActiveGeminiModel, getFallbackGeminiModel } from '../services/settings.js';
import { recordUsage } from '../services/usage.js';
import { generate, GeminiError, type ChatTurn, type GenerateResult } from './gemini.js';

const FALLBACK_CODES = new Set(['upstream', 'network', 'rate_limited', 'quota', 'not_found']);

export interface RunInput {
  turns: ChatTurn[];
  systemInstruction?: string;
  maxOutputTokens: number;
  temperature?: number;
  json?: boolean;
  googleSearch?: boolean;
  timeoutMs?: number;
}

export async function runGemini(
  db: Db,
  userId: string,
  operation: string,
  input: RunInput,
  fetchImpl: typeof fetch = fetch,
): Promise<GenerateResult> {
  const active = await getActiveGeminiModel(db);
  if (!active.model)
    throw new HttpError(
      409,
      'gemini_model_missing',
      'Nenhum modelo Gemini ativo. Peça ao administrador para escolher em Configurações.',
    );
  const key = await getSecretValue(db, 'GEMINI_API_KEY');
  const fallback = await getFallbackGeminiModel(db);
  const chain = [active.model, ...(fallback && fallback !== active.model ? [fallback] : [])];
  let lastError: unknown = null;
  for (const model of chain) {
    const t0 = Date.now();
    try {
      const r = await generate(
        key,
        model,
        { ...input, retries: 1, timeoutMs: input.timeoutMs ?? 200_000 },
        fetchImpl,
      );
      await recordUsage(db, {
        userId,
        provider: 'gemini',
        operation: `generateContent.${operation}`,
        model,
        inputTokens: r.usage.promptTokens,
        outputTokens: r.usage.outputTokens,
        thoughtsTokens: r.usage.thoughtsTokens,
        status: 'ok',
        latencyMs: Date.now() - t0,
      });
      return r;
    } catch (err) {
      lastError = err;
      await recordUsage(db, {
        userId,
        provider: 'gemini',
        operation: `generateContent.${operation}`,
        model,
        status: 'error',
        errorCode: err instanceof GeminiError ? err.code : 'internal',
        latencyMs: Date.now() - t0,
      });
      if (!(err instanceof GeminiError && FALLBACK_CODES.has(err.code))) break;
    }
  }
  if (lastError instanceof Error) throw lastError;
  throw new Error('Falha ao consultar a Gemini.');
}

/** Extrai o objeto JSON de uma resposta (tolera cercas de código e texto ao redor). */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('A IA não devolveu um JSON válido.');
  }
}

export function aiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof GeminiError || err instanceof HttpError) return err.message;
  if (err instanceof SyntaxError) return 'A resposta da IA veio incompleta. Tente gerar novamente.';
  if (err instanceof Error && err.message) return err.message.slice(0, 400);
  return fallback;
}
