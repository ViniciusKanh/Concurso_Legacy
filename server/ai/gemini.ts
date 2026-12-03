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
      | 'quota'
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

/** Corpo de erro padrão das APIs Google: { error: { code, message, status } }. */
interface GoogleErrorBody {
  error?: { code?: number; message?: string; status?: string };
}

/** Limpa a mensagem do Google para exibição (sem quebras, tamanho limitado, sem a chave). */
function cleanGoogleMessage(msg: string | undefined, key: string): string {
  if (!msg) return '';
  const safe = key ? msg.split(key).join('[chave]') : msg;
  return safe.replace(/\s+/g, ' ').trim().slice(0, 280);
}

/**
 * Traduz a recusa do Google em uma mensagem útil, preservando o motivo original
 * (ex.: cota gratuita zerada para o modelo, modalidade não suportada, chave inválida).
 */
export function mapGoogleError(status: number, body: GoogleErrorBody | null, key = ''): GeminiError {
  const gStatus = body?.error?.status ?? '';
  const gMsg = cleanGoogleMessage(body?.error?.message, key);
  const detail = gMsg
    ? ` Resposta do Google (${status}${gStatus ? ` ${gStatus}` : ''}): ${gMsg}`
    : ` (HTTP ${status})`;
  const low = gMsg.toLowerCase();
  if (status === 429 || gStatus === 'RESOURCE_EXHAUSTED') {
    const zero = /limit:\s*0\b/.test(low) || low.includes('free_tier') || low.includes('free tier');
    return new GeminiError(
      zero ? 'quota' : 'rate_limited',
      (zero
        ? 'Este modelo não tem cota gratuita no seu projeto Google (limite 0). Escolha um modelo "Flash"/"Flash-Lite" ou ative o faturamento no Google AI Studio.'
        : 'Limite de uso da Gemini atingido para este modelo. Aguarde alguns instantes ou escolha outro modelo.') +
        detail,
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    low.includes('api key not valid') ||
    gStatus === 'PERMISSION_DENIED'
  )
    return new GeminiError(
      'invalid_key',
      'Chave da Gemini inválida ou sem permissão para este modelo.' + detail,
    );
  if (status === 404 || gStatus === 'NOT_FOUND')
    return new GeminiError('not_found', 'Modelo não encontrado ou não disponível para a sua chave.' + detail);
  if (low.includes('location is not supported'))
    return new GeminiError(
      'bad_request',
      'A Gemini API não está disponível para a região desta requisição.' + detail,
    );
  if (low.includes('response modalit') || low.includes('only supports') || low.includes('modality'))
    return new GeminiError(
      'bad_request',
      'Este modelo não gera texto para chat (é de áudio, imagem ou outra modalidade).' + detail,
    );
  if (status === 400) return new GeminiError('bad_request', 'A Gemini recusou a requisição.' + detail);
  if (status === 503 || status === 500)
    return new GeminiError(
      'upstream',
      'A Gemini está instável ou sobrecarregada agora. Tente novamente.' + detail,
    );
  return new GeminiError('upstream', 'Resposta inesperada da Gemini API.' + detail);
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
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as GoogleErrorBody | null;
    throw mapGoogleError(res.status, body, key);
  }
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
      if (MODEL_ID_RE.test(id) && isTextChatModel(id)) out.push(toInfo(id, m));
    }
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out.sort((a, b) => modelRank(a.id) - modelRank(b.id) || a.id.localeCompare(b.id));
}

/**
 * Modelos que aceitam generateContent mas não servem para chat de texto
 * (voz/TTS, geração de imagem, áudio nativo/live, embeddings, robótica, uso de computador).
 */
const NON_CHAT = /(tts|image|imagen|native-audio|live|audio|embedding|aqa|robotics|computer-use|veo|lyria)/i;
export function isTextChatModel(id: string): boolean {
  return !NON_CHAT.test(id);
}

/** Ordem sugerida: estáveis "flash"/"flash-lite" primeiro (têm cota gratuita na maioria das contas). */
export function modelRank(id: string): number {
  const preview = /(preview|exp|experimental)/i.test(id) ? 10 : 0;
  if (/flash-lite/i.test(id)) return 1 + preview;
  if (/flash/i.test(id)) return 0 + preview;
  if (/^gemini-.*pro/i.test(id)) return 3 + preview;
  if (/^gemma/i.test(id)) return 6 + preview;
  return 8 + preview;
}

/** Sugestão de modelo para começar: o primeiro estável "flash" da lista. */
export function recommendedModel(models: GeminiModelInfo[]): string | null {
  return models.find((m) => modelRank(m.id) <= 1)?.id ?? models[0]?.id ?? null;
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
