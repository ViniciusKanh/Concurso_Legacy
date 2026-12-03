/**
 * Cliente mínimo da Gemini API (REST v1beta), somente servidor.
 * A chave vai no cabeçalho x-goog-api-key — nunca na URL, em logs ou na resposta ao cliente.
 */
const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiError extends Error {
  constructor(
    public code:
      | 'not_configured'
      | 'invalid_key'
      | 'not_found'
      | 'rate_limited'
      | 'bad_request'
      | 'network'
      | 'upstream',
    message: string,
  ) {
    super(message);
  }
}

export interface GeminiModelInfo {
  id: string;
  displayName: string;
  description: string;
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  thinking: boolean;
}

export const MODEL_ID_RE = /^[a-zA-Z0-9.\-_]{2,120}$/;

function apiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new GeminiError('not_configured', 'GEMINI_API_KEY não configurada no servidor.');
  return key;
}

function mapStatus(status: number): GeminiError {
  if (status === 400)
    return new GeminiError(
      'bad_request',
      'Requisição recusada pela Gemini API (verifique modelo e parâmetros).',
    );
  if (status === 401 || status === 403)
    return new GeminiError('invalid_key', 'Chave da Gemini inválida ou sem permissão.');
  if (status === 404) return new GeminiError('not_found', 'Modelo não encontrado.');
  if (status === 429)
    return new GeminiError('rate_limited', 'Limite de uso da Gemini atingido. Tente mais tarde.');
  return new GeminiError('upstream', `Resposta inesperada da Gemini API (${status}).`);
}

async function call(
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  timeoutMs = 20_000,
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchImpl(`${BASE}/${path}`, {
      ...init,
      headers: {
        'x-goog-api-key': apiKey(),
        'content-type': 'application/json',
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (e instanceof GeminiError) throw e;
    throw new GeminiError('network', 'Não foi possível contatar a Gemini API (rede ou tempo esgotado).');
  }
  if (!res.ok) throw mapStatus(res.status);
  return res.json();
}

interface RawModel {
  name?: string;
  displayName?: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  thinking?: boolean;
  supportedGenerationMethods?: string[];
}

/** Lista os modelos da conta que suportam generateContent (dados reais da API, sem lista fixa). */
export async function listGenerativeModels(fetchImpl: typeof fetch = fetch): Promise<GeminiModelInfo[]> {
  const out: GeminiModelInfo[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 5; page++) {
    const qs = new URLSearchParams({ pageSize: '1000', ...(pageToken ? { pageToken } : {}) });
    const body = (await call(`models?${qs}`, { method: 'GET' }, fetchImpl)) as {
      models?: RawModel[];
      nextPageToken?: string;
    };
    for (const m of body.models ?? []) {
      if (!m.name || !m.supportedGenerationMethods?.includes('generateContent')) continue;
      const id = m.name.replace(/^models\//, '');
      if (!MODEL_ID_RE.test(id)) continue;
      out.push({
        id,
        displayName: m.displayName ?? id,
        description: (m.description ?? '').slice(0, 300),
        inputTokenLimit: m.inputTokenLimit ?? null,
        outputTokenLimit: m.outputTokenLimit ?? null,
        thinking: Boolean(m.thinking),
      });
    }
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export async function getModel(
  model: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiModelInfo & { canGenerate: boolean }> {
  if (!MODEL_ID_RE.test(model)) throw new GeminiError('bad_request', 'Identificador de modelo inválido.');
  const m = (await call(`models/${model}`, { method: 'GET' }, fetchImpl)) as RawModel;
  return {
    id: model,
    displayName: m.displayName ?? model,
    description: (m.description ?? '').slice(0, 300),
    inputTokenLimit: m.inputTokenLimit ?? null,
    outputTokenLimit: m.outputTokenLimit ?? null,
    thinking: Boolean(m.thinking),
    canGenerate: Boolean(m.supportedGenerationMethods?.includes('generateContent')),
  };
}

export interface GenerateResult {
  model: string;
  text: string;
  finishReason: string | null;
  usage: {
    promptTokens: number | null;
    outputTokens: number | null;
    thoughtsTokens: number | null;
    totalTokens: number | null;
  };
}

/** Geração de texto simples (usado pelo laboratório). maxOutputTokens limita custo. */
export async function generateText(
  model: string,
  prompt: string,
  maxOutputTokens: number,
  fetchImpl: typeof fetch = fetch,
): Promise<GenerateResult> {
  if (!MODEL_ID_RE.test(model)) throw new GeminiError('bad_request', 'Identificador de modelo inválido.');
  const body = (await call(
    `models/${model}:generateContent`,
    {
      method: 'POST',
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens },
      }),
    },
    fetchImpl,
    60_000,
  )) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
      totalTokenCount?: number;
    };
  };
  const cand = body.candidates?.[0];
  const text = (cand?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? '')
    .join('')
    .slice(0, 20_000);
  const u = body.usageMetadata ?? {};
  return {
    model,
    text,
    finishReason: cand?.finishReason ?? null,
    usage: {
      promptTokens: u.promptTokenCount ?? null,
      outputTokens: u.candidatesTokenCount ?? null,
      thoughtsTokens: u.thoughtsTokenCount ?? null,
      totalTokens: u.totalTokenCount ?? null,
    },
  };
}
