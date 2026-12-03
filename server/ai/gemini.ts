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
      | 'upstream'
      | 'blocked',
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
  key: string | null,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  timeoutMs = 20_000,
): Promise<unknown> {
  if (!key)
    throw new GeminiError(
      'not_configured',
      'Chave da Gemini não configurada (cadastre no Painel Administrativo).',
    );
  let res: Response;
  try {
    res = await fetchImpl(`${BASE}/${path}`, {
      ...init,
      headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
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

function toInfo(id: string, m: RawModel): GeminiModelInfo {
  return {
    id,
    displayName: m.displayName ?? id,
    description: (m.description ?? '').slice(0, 300),
    inputTokenLimit: m.inputTokenLimit ?? null,
    outputTokenLimit: m.outputTokenLimit ?? null,
    thinking: Boolean(m.thinking),
  };
}

/** Lista os modelos da conta que suportam generateContent (dados reais da API, sem lista fixa). */
export async function listGenerativeModels(
  key: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiModelInfo[]> {
  const out: GeminiModelInfo[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 5; page++) {
    const qs = new URLSearchParams({ pageSize: '1000', ...(pageToken ? { pageToken } : {}) });
    const body = (await call(key, `models?${qs}`, { method: 'GET' }, fetchImpl)) as {
      models?: RawModel[];
      nextPageToken?: string;
    };
    for (const m of body.models ?? []) {
      if (!m.name || !m.supportedGenerationMethods?.includes('generateContent')) continue;
      const id = m.name.replace(/^models\//, '');
      if (MODEL_ID_RE.test(id)) out.push(toInfo(id, m));
    }
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export async function getModel(
  key: string | null,
  model: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiModelInfo & { canGenerate: boolean }> {
  if (!MODEL_ID_RE.test(model)) throw new GeminiError('bad_request', 'Identificador de modelo inválido.');
  const m = (await call(key, `models/${model}`, { method: 'GET' }, fetchImpl)) as RawModel;
  return {
    ...toInfo(model, m),
    canGenerate: Boolean(m.supportedGenerationMethods?.includes('generateContent')),
  };
}

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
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

/** Geração com histórico e instrução de sistema. maxOutputTokens limita custo. */
export async function generate(
  key: string | null,
  model: string,
  input: { turns: ChatTurn[]; systemInstruction?: string; maxOutputTokens: number; temperature?: number },
  fetchImpl: typeof fetch = fetch,
): Promise<GenerateResult> {
  if (!MODEL_ID_RE.test(model)) throw new GeminiError('bad_request', 'Identificador de modelo inválido.');
  const body = (await call(
    key,
    `models/${model}:generateContent`,
    {
      method: 'POST',
      body: JSON.stringify({
        ...(input.systemInstruction
          ? { systemInstruction: { parts: [{ text: input.systemInstruction }] } }
          : {}),
        contents: input.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
        generationConfig: {
          maxOutputTokens: input.maxOutputTokens,
          ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
        },
      }),
    },
    fetchImpl,
    60_000,
  )) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
    }>;
    promptFeedback?: { blockReason?: string };
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
      totalTokenCount?: number;
    };
  };
  if (body.promptFeedback?.blockReason)
    throw new GeminiError('blocked', 'A mensagem foi bloqueada pelos filtros de segurança do Gemini.');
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

export function generateText(
  key: string | null,
  model: string,
  prompt: string,
  maxOutputTokens: number,
  fetchImpl: typeof fetch = fetch,
): Promise<GenerateResult> {
  return generate(key, model, { turns: [{ role: 'user', text: prompt }], maxOutputTokens }, fetchImpl);
}
