/**
 * Leitura complementar pela API pública e gratuita da Wikipédia em português (sem chave).
 * Busca: /w/rest.php/v1/search/page · Resumo: /api/rest_v1/page/summary/{título}.
 * Conteúdo sob licença CC BY-SA 4.0 — sempre exibido com o link e a atribuição.
 */
const BASE = 'https://pt.wikipedia.org';
const UA = 'ConcursoLegacy/0.3 (plataforma educacional; https://concursolegacy.vercel.app)';

export interface WikiReading {
  title: string;
  extract: string;
  url: string;
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetchImpl(url, {
      headers: { 'Api-User-Agent': UA, 'User-Agent': UA, Accept: 'application/json' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Busca até `limit` verbetes relevantes e devolve resumos curtos (texto puro). */
export async function searchWikipedia(
  q: string,
  limit = 3,
  fetchImpl: typeof fetch = fetch,
): Promise<WikiReading[]> {
  const query = q.replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!query) return [];
  const search = (await getJson(
    `${BASE}/w/rest.php/v1/search/page?${new URLSearchParams({ q: query, limit: String(limit + 2) })}`,
    fetchImpl,
  )) as { pages?: Array<{ key?: string; title?: string }> } | null;
  const out: WikiReading[] = [];
  for (const p of search?.pages ?? []) {
    if (!p.key || out.length >= limit) continue;
    const sum = (await getJson(
      `${BASE}/api/rest_v1/page/summary/${encodeURIComponent(p.key)}`,
      fetchImpl,
    )) as {
      type?: string;
      title?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    } | null;
    const url = sum?.content_urls?.desktop?.page ?? '';
    if (!sum || sum.type === 'disambiguation' || !sum.extract || !/^https:\/\/pt\.wikipedia\.org\//.test(url))
      continue;
    out.push({
      title: (sum.title ?? p.title ?? p.key).slice(0, 200),
      extract: sum.extract.slice(0, 1200),
      url,
    });
  }
  return out;
}
