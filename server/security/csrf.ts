import { HttpError } from '../http/errors.js';

export const CSRF_HEADER = 'x-cl-request';

/**
 * Proteção CSRF em duas camadas para métodos que alteram estado:
 * 1) Cabeçalho customizado obrigatório (força preflight CORS em origens externas, que não é autorizado);
 * 2) Origin/Referer deve coincidir com o host da requisição ou com APP_ORIGIN.
 * Somado ao cookie SameSite=Lax.
 */
export function assertSameOrigin(request: Request, appOrigin?: string): void {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  if (request.headers.get(CSRF_HEADER) !== '1') {
    throw new HttpError(403, 'csrf_rejected', 'Requisição recusada por segurança.');
  }
  const url = new URL(request.url);
  const allowed = new Set<string>([url.origin]);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  if (forwardedHost) allowed.add(`${forwardedProto}://${forwardedHost}`);
  if (appOrigin) allowed.add(new URL(appOrigin).origin);

  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  let source: string | null = origin;
  if (!source && referer) {
    try {
      source = new URL(referer).origin;
    } catch {
      source = null;
    }
  }
  if (!source || !allowed.has(source)) {
    throw new HttpError(403, 'csrf_rejected', 'Requisição recusada por segurança.');
  }
}

export function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0]!.trim() === 'https';
  return new URL(request.url).protocol === 'https:';
}
