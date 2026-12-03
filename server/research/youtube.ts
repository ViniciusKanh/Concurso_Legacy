/**
 * Cliente mínimo da YouTube Data API v3 (somente servidor).
 * A API aceita chave de desenvolvedor como parâmetro `key`; a URL nunca é registrada em log nem devolvida.
 * Nada é baixado ou republicado: apenas metadados e o player oficial (14_INTEGRACAO_YOUTUBE).
 */
const BASE = 'https://www.googleapis.com/youtube/v3';

export class YouTubeError extends Error {
  constructor(
    public code: 'not_configured' | 'invalid_key' | 'quota' | 'bad_request' | 'network' | 'upstream',
    message: string,
  ) {
    super(message);
  }
}

export interface VideoResult {
  videoId: string;
  title: string;
  channelTitle: string;
  publishedAt: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  embeddable: boolean | null;
  privacyStatus: string | null;
  defaultAudioLanguage: string | null;
  url: string;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function parseIsoDuration(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m) return null;
  const [, d, h, min, s] = m;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0);
}

async function get(
  key: string | null,
  path: string,
  params: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  if (!key)
    throw new YouTubeError(
      'not_configured',
      'Chave do YouTube não configurada (cadastre no painel administrativo).',
    );
  const qs = new URLSearchParams({ ...params, key });
  let res: Response;
  try {
    res = await fetchImpl(`${BASE}/${path}?${qs}`, { method: 'GET', signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new YouTubeError('network', 'Não foi possível contatar a YouTube Data API.');
  }
  if (!res.ok) {
    let reason: string;
    try {
      const body = (await res.json()) as { error?: { errors?: Array<{ reason?: string }> } };
      reason = body.error?.errors?.[0]?.reason ?? '';
    } catch {
      reason = '';
    }
    if (res.status === 403 && /quota/i.test(reason))
      throw new YouTubeError('quota', 'Cota diária da YouTube Data API esgotada.');
    if (res.status === 400 && /keyInvalid/i.test(reason))
      throw new YouTubeError('invalid_key', 'Chave do YouTube inválida.');
    if (res.status === 403)
      throw new YouTubeError(
        'invalid_key',
        'Chave do YouTube sem permissão (habilite a YouTube Data API v3 no projeto da chave).',
      );
    if (res.status === 400) throw new YouTubeError('bad_request', 'Busca recusada pela YouTube Data API.');
    throw new YouTubeError('upstream', `Resposta inesperada da YouTube Data API (${res.status}).`);
  }
  return res.json();
}

/** Busca vídeos reais e completa com duração e permissão de incorporação (search.list + videos.list). */
export async function searchVideos(
  key: string | null,
  q: string,
  opts: { maxResults: number; embeddableOnly: boolean },
  fetchImpl: typeof fetch = fetch,
): Promise<{ results: VideoResult[] }> {
  const search = (await get(
    key,
    'search',
    {
      part: 'snippet',
      q,
      type: 'video',
      maxResults: String(opts.maxResults),
      relevanceLanguage: 'pt',
      regionCode: 'BR',
      safeSearch: 'strict',
      ...(opts.embeddableOnly ? { videoEmbeddable: 'true' } : {}),
    },
    fetchImpl,
  )) as { items?: Array<{ id?: { videoId?: string } }> };
  const ids = (search.items ?? [])
    .map((i) => i.id?.videoId)
    .filter((id): id is string => !!id && VIDEO_ID_RE.test(id));
  if (ids.length === 0) return { results: [] };
  const details = (await get(
    key,
    'videos',
    { part: 'snippet,contentDetails,status', id: ids.join(',') },
    fetchImpl,
  )) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        publishedAt?: string;
        defaultAudioLanguage?: string;
        thumbnails?: Record<string, { url?: string }>;
      };
      contentDetails?: { duration?: string };
      status?: { embeddable?: boolean; privacyStatus?: string };
    }>;
  };
  const byId = new Map((details.items ?? []).map((v) => [v.id, v]));
  const results = ids
    .map((id) => byId.get(id))
    .filter((v): v is NonNullable<typeof v> => !!v)
    .map((v) => {
      const thumb = v.snippet?.thumbnails?.medium?.url ?? v.snippet?.thumbnails?.default?.url ?? null;
      return {
        videoId: v.id,
        title: v.snippet?.title ?? '(sem título)',
        channelTitle: v.snippet?.channelTitle ?? '',
        publishedAt: v.snippet?.publishedAt ?? null,
        thumbnailUrl: thumb && /^https:\/\/i\.ytimg\.com\//.test(thumb) ? thumb : null,
        durationSeconds: parseIsoDuration(v.contentDetails?.duration),
        embeddable: v.status?.embeddable ?? null,
        privacyStatus: v.status?.privacyStatus ?? null,
        defaultAudioLanguage: v.snippet?.defaultAudioLanguage ?? null,
        url: `https://www.youtube.com/watch?v=${v.id}`,
      };
    });
  // search.list consome a cota de buscas do projeto (limite diário próprio); videos.list usa a cota geral.
  return { results };
}

/** Valida a chave com uma chamada leve (i18nLanguages), sem usar a cota de buscas. */
export async function validateYouTubeKey(key: string | null, fetchImpl: typeof fetch = fetch): Promise<void> {
  await get(key, 'i18nLanguages', { part: 'snippet', hl: 'pt_BR' }, fetchImpl);
}
