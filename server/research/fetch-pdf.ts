/**
 * Download de PDF por link com proteção contra SSRF:
 * - apenas http(s), portas padrão; sem credenciais na URL;
 * - todos os IPs resolvidos precisam ser públicos (bloqueia rede interna, loopback, link-local, metadados);
 * - redirecionamentos seguidos manualmente (até 3), revalidando cada destino;
 * - limite de bytes e de tempo; exige assinatura %PDF.
 * Risco residual documentado: DNS rebinding entre a checagem e a conexão.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { HttpError } from '../http/errors.js';

function isPrivateIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (v === 6) {
    const low = ip.toLowerCase();
    if (low === '::1' || low === '::') return true;
    if (
      low.startsWith('fc') ||
      low.startsWith('fd') ||
      low.startsWith('fe8') ||
      low.startsWith('fe9') ||
      low.startsWith('fea') ||
      low.startsWith('feb')
    )
      return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(low);
    if (mapped) return isPrivateIp(mapped[1]!);
    return false;
  }
  return true;
}

export const linkGuard = {
  /** Substituível nos testes. */
  resolve: async (host: string): Promise<string[]> =>
    (await lookup(host, { all: true })).map((r) => r.address),
};

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(422, 'invalid_url', 'Link inválido.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new HttpError(422, 'invalid_url', 'Use um link http(s).');
  if (url.username || url.password)
    throw new HttpError(422, 'invalid_url', 'Links com usuário/senha não são aceitos.');
  if (url.port && url.port !== '80' && url.port !== '443')
    throw new HttpError(422, 'invalid_url', 'Porta não permitida.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new HttpError(422, 'blocked_url', 'Endereço não permitido.');
  }
  const ips = isIP(host) ? [host] : await linkGuard.resolve(host).catch(() => [] as string[]);
  if (ips.length === 0) throw new HttpError(422, 'invalid_url', 'Não foi possível encontrar esse endereço.');
  if (ips.some(isPrivateIp))
    throw new HttpError(422, 'blocked_url', 'Endereço não permitido (rede interna).');
  return url;
}

export async function fetchPdf(
  rawUrl: string,
  maxBytes: number,
  fetchImpl: typeof fetch = fetch,
): Promise<{ bytes: Uint8Array; fileName: string; finalUrl: string }> {
  let url = await assertPublicUrl(rawUrl);
  let res: Response | null = null;
  for (let hop = 0; hop <= 3; hop++) {
    try {
      res = await fetchImpl(url, {
        redirect: 'manual',
        headers: {
          accept: 'application/pdf,*/*;q=0.5',
          'user-agent': 'ConcursoLegacy/1.0 (+leitura de edital)',
        },
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      throw new HttpError(
        502,
        'download_failed',
        'Não foi possível baixar o arquivo (site fora do ar ou bloqueando acesso automático). Baixe o PDF e envie pelo botão de arquivo.',
      );
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc || hop === 3) throw new HttpError(422, 'too_many_redirects', 'O link redireciona demais.');
      url = await assertPublicUrl(new URL(loc, url).toString());
      continue;
    }
    break;
  }
  if (!res || !res.ok) {
    throw new HttpError(
      502,
      'download_failed',
      `O site respondeu com erro (${res?.status ?? '—'}). Baixe o PDF e envie pelo botão de arquivo.`,
    );
  }
  const declared = Number(res.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new HttpError(413, 'too_large', 'O PDF passa de 30 MB.');
  const reader = res.body?.getReader();
  if (!reader) throw new HttpError(502, 'download_failed', 'Resposta vazia do site.');
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new HttpError(413, 'too_large', 'O PDF passa de 30 MB.');
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    bytes.set(p, off);
    off += p.byteLength;
  }
  if (!isPdf(bytes)) {
    throw new HttpError(
      422,
      'not_pdf',
      'O link não aponta para um PDF (talvez seja a página do concurso). Abra a página e copie o link do arquivo .pdf do edital.',
    );
  }
  const last = decodeURIComponent(url.pathname.split('/').pop() || 'edital.pdf');
  const fileName = (/\.pdf$/i.test(last) ? last : `${last || 'edital'}.pdf`)
    .replace(/[^\w.\- ]+/g, '_')
    .slice(0, 120);
  return { bytes, fileName, finalUrl: url.toString() };
}

export function isPdf(bytes: Uint8Array): boolean {
  // "%PDF-" pode vir após alguns bytes de lixo (até 1 KB), como a especificação tolera.
  const head = Buffer.from(bytes.subarray(0, 1024)).toString('latin1');
  return head.includes('%PDF-');
}
