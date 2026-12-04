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
 * (voz/TTS, transcrição, imagem, áudio nativo/live, embeddings, robótica, agentes e pesquisas longas).
 */
const NON_CHAT =
  /(tts|transcribe|image|imagen|banana|native-audio|live|audio|embedding|aqa|robotics|computer-use|customtools|antigravity|deep-research|veo|lyria)/i;
export function isTextChatModel(id: string): boolean {
  return !NON_CHAT.test(id);
}

/** Versão numérica do id (ex.: gemini-3.5-flash → 3.5); 0 quando não houver. */
function versionOf(id: string): number {
  const m = /gemini-(\d+(?:\.\d+)?)/i.exec(id);
  return m ? Number(m[1]) : 0;
}

/**
 * Ordem sugerida (menor = melhor). "Flash-Lite" costuma ter mais folga de capacidade e cota gratuita;
 * apelidos "-latest" acompanham o modelo atual; versões mais novas vêm antes; prévias por último.
 */
export function modelRank(id: string): number {
  const preview = /(preview|exp|experimental)/i.test(id) ? 20 : 0;
  // fração para ordenar por versão decrescente dentro do mesmo grupo
  const v = versionOf(id);
  const byVersion = v ? (10 - Math.min(v, 9.9)) / 10 : 0.99;
  let group: number;
  if (/flash-lite-latest/i.test(id)) group = 0;
  else if (/flash-lite/i.test(id)) group = 1;
  else if (/flash-latest/i.test(id)) group = 2;
  else if (/^gemini-[\d.]+-flash$/i.test(id)) group = 3;
  else if (/pro-latest/i.test(id)) group = 5;
  else if (/^gemini-[\d.]+-pro$/i.test(id)) group = 6;
  else if (/^gemma/i.test(id)) group = 7;
  else group = 9;
  return group + byVersion * 0.9 + preview;
}

/** Sugestão de modelo para começar: o primeiro estável "flash" da lista. */
export function recommendedModel(models: GeminiModelInfo[]): string | null {
  return [...models].sort((a, b) => modelRank(a.id) - modelRank(b.id))[0]?.id ?? null;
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
  /** Arquivos já enviados à File API (ex.: PDF do edital), anexados antes do texto. */
  files?: Array<{ uri: string; mimeType: string }>;
}

export interface GroundingSource {
  uri: string;
  title: string;
}

export interface GenerateResult {
  model: string;
  text: string;
  finishReason: string | null;
  /** Fontes da busca do Google (somente com googleSearch). */
  grounding?: { sources: GroundingSource[]; queries: string[] };
  usage: {
    promptTokens: number | null;
    outputTokens: number | null;
    thoughtsTokens: number | null;
    totalTokens: number | null;
  };
}

/** Geração com histórico e instrução de sistema. maxOutputTokens limita custo. */
/** Espera entre tentativas (substituível nos testes). */
export const retryDelay: { ms: (attempt: number) => number } = {
  ms: (attempt) => (attempt === 1 ? 1500 : 4000),
};

/**
 * Geração com retentativas limitadas apenas para falhas transitórias do Google
 * (503 sobrecarga / 500), com espera crescente. Timeouts e erros de cota/chave não são repetidos.
 */
export async function generate(
  key: string | null,
  model: string,
  input: {
    turns: ChatTurn[];
    systemInstruction?: string;
    maxOutputTokens: number;
    temperature?: number;
    timeoutMs?: number;
    retries?: number;
    json?: boolean;
    googleSearch?: boolean;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<GenerateResult> {
  const retries = input.retries ?? 2;
  for (let attempt = 0; ; attempt++) {
    try {
      return await generateOnce(key, model, input, fetchImpl);
    } catch (e) {
      const transient = e instanceof GeminiError && e.code === 'upstream';
      if (!transient || attempt >= retries) throw e;
      await new Promise((r) => setTimeout(r, retryDelay.ms(attempt + 1)));
    }
  }
}

async function generateOnce(
  key: string | null,
  model: string,
  input: {
    turns: ChatTurn[];
    systemInstruction?: string;
    maxOutputTokens: number;
    temperature?: number;
    timeoutMs?: number;
    json?: boolean;
    googleSearch?: boolean;
  },
  fetchImpl: typeof fetch,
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
        contents: input.turns.map((t) => ({
          role: t.role,
          parts: [
            ...(t.files ?? []).map((f) => ({ fileData: { mimeType: f.mimeType, fileUri: f.uri } })),
            { text: t.text },
          ],
        })),
        ...(input.googleSearch ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: {
          maxOutputTokens: input.maxOutputTokens,
          ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
          ...(input.json ? { responseMimeType: 'application/json' } : {}),
        },
      }),
    },
    fetchImpl,
    input.timeoutMs ?? 45_000,
  )) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        webSearchQueries?: string[];
      };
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
    .slice(0, 400_000);
  const u = body.usageMetadata ?? {};
  const gm = cand?.groundingMetadata;
  return {
    model,
    text,
    finishReason: cand?.finishReason ?? null,
    ...(input.googleSearch
      ? {
          grounding: {
            sources: (gm?.groundingChunks ?? [])
              .map((c) => ({ uri: c.web?.uri ?? '', title: (c.web?.title ?? '').slice(0, 200) }))
              .filter((c) => /^https:\/\//.test(c.uri)),
            queries: (gm?.webSearchQueries ?? []).map((q) => String(q).slice(0, 200)).slice(0, 20),
          },
        }
      : {}),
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

// ---------- File API (documentos grandes, guardados pelo Google por 48 h) ----------
const UPLOAD_BASE = 'https://generativelanguage.googleapis.com/upload/v1beta/files';

export interface UploadedFile {
  name: string;
  uri: string;
  mimeType: string;
}

/**
 * Envia um arquivo pelo protocolo retomável da File API em uma única etapa (start + upload/finalize)
 * e aguarda o processamento terminar (estado ACTIVE). A chave vai só no cabeçalho.
 */
export async function uploadFile(
  key: string | null,
  bytes: Uint8Array,
  mimeType: string,
  displayName: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UploadedFile> {
  if (!key)
    throw new GeminiError(
      'not_configured',
      'Chave da Gemini não configurada (cadastre no Painel Administrativo).',
    );
  let start: Response;
  try {
    start = await fetchImpl(UPLOAD_BASE, {
      method: 'POST',
      headers: {
        'x-goog-api-key': key,
        'X-Goog-Upload-Protocol': 'resumable',
        'X-Goog-Upload-Command': 'start',
        'X-Goog-Upload-Header-Content-Length': String(bytes.byteLength),
        'X-Goog-Upload-Header-Content-Type': mimeType,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ file: { display_name: displayName.slice(0, 120) } }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new GeminiError('network', 'Não foi possível contatar a File API da Gemini.');
  }
  if (!start.ok)
    throw mapGoogleError(start.status, (await start.json().catch(() => null)) as GoogleErrorBody | null, key);
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!uploadUrl) throw new GeminiError('upstream', 'A File API não retornou o endereço de envio.');
  let done: Response;
  try {
    done = await fetchImpl(uploadUrl, {
      method: 'POST',
      headers: {
        'Content-Length': String(bytes.byteLength),
        'X-Goog-Upload-Offset': '0',
        'X-Goog-Upload-Command': 'upload, finalize',
      },
      body: bytes as unknown as BodyInit,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new GeminiError('network', 'Falha ao enviar o arquivo para a Gemini (rede ou tempo esgotado).');
  }
  if (!done.ok)
    throw mapGoogleError(done.status, (await done.json().catch(() => null)) as GoogleErrorBody | null, key);
  const info = (
    (await done.json()) as { file?: { name?: string; uri?: string; mimeType?: string; state?: string } }
  ).file;
  if (!info?.name || !info.uri) throw new GeminiError('upstream', 'Resposta inesperada da File API.');
  let state = info.state ?? 'ACTIVE';
  for (let i = 0; state === 'PROCESSING' && i < 30; i++) {
    await new Promise((r) => setTimeout(r, uploadPoll.ms));
    const st = (await call(key, info.name, { method: 'GET' }, fetchImpl)) as { state?: string };
    state = st.state ?? 'ACTIVE';
  }
  if (state === 'FAILED')
    throw new GeminiError(
      'bad_request',
      'A Gemini não conseguiu processar este PDF (arquivo corrompido ou protegido?).',
    );
  if (state === 'PROCESSING')
    throw new GeminiError(
      'upstream',
      'O PDF ainda está sendo processado pela Gemini. Tente novamente em instantes.',
    );
  return { name: info.name, uri: info.uri, mimeType: info.mimeType ?? mimeType };
}
/** Intervalo de verificação do processamento (substituível nos testes). */
export const uploadPoll = { ms: 2000 };

/** Remove o arquivo da File API (melhor esforço; ele expira sozinho em 48 h). */
export async function deleteFile(
  key: string | null,
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!key || !/^files\/[a-z0-9-]+$/i.test(name)) return;
  await fetchImpl(`${BASE}/${name}`, { method: 'DELETE', headers: { 'x-goog-api-key': key } }).catch(
    () => undefined,
  );
}

/**
 * Pontuação de capacidade (maior = mais poderoso), só pelo identificador público:
 * versão maior primeiro; Pro/Ultra/nomes de linha principal acima de Flash; Flash-Lite e Gemma abaixo.
 * É uma heurística para ordenar candidatos — a disponibilidade real é confirmada por uma geração de teste.
 */
export function powerScore(id: string): number {
  const v = versionOf(id);
  let tier = 3; // linha principal sem sufixo conhecido (ex.: gemini-4-argon)
  if (/ultra/i.test(id)) tier = 7;
  else if (/pro/i.test(id)) tier = 6;
  else if (/flash-lite|lite/i.test(id)) tier = -8;
  else if (/flash/i.test(id)) tier = 0;
  if (/^gemma/i.test(id)) tier = -20;
  const preview = /(preview|exp|experimental)/i.test(id) ? -0.5 : 0;
  return (v || 1) * 10 + tier + preview;
}

/** Ordem para tutoria: rápidos e atuais primeiro (Flash mais novo), depois os demais por capacidade. */
export function tutorScore(id: string): number {
  const v = versionOf(id);
  const flash = /flash/i.test(id) && !/lite/i.test(id) ? 100 : /lite/i.test(id) ? 40 : 60;
  const preview = /(preview|exp|experimental)/i.test(id) ? -0.5 : 0;
  return flash + (v || 1) * 2 + preview;
}
