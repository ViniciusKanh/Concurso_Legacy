import { HttpError } from './errors.js';

export interface RequestContext {
  requestId: string;
  /** Cabeçalhos Set-Cookie acumulados pelos handlers. */
  cookies: string[];
}

const SECURITY_HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

function build(ctx: RequestContext, status: number, body: unknown): Response {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set('x-request-id', ctx.requestId);
  for (const c of ctx.cookies) headers.append('set-cookie', c);
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

export function ok<T>(ctx: RequestContext, data: T, status = 200): Response {
  return build(ctx, status, { data, error: null, requestId: ctx.requestId });
}

export function fail(ctx: RequestContext, err: unknown): Response {
  if (err instanceof HttpError) {
    return build(ctx, err.status, {
      data: null,
      error: { code: err.code, message: err.message, ...(err.fields ? { fields: err.fields } : {}) },
      requestId: ctx.requestId,
    });
  }
  // Nunca retornar stack trace; registrar apenas o essencial.
  const name = err instanceof Error ? err.name : 'UnknownError';
  // Mostra o início da mensagem e a causa raiz (ex.: "no such table"), sem parâmetros de consulta.
  const message =
    err instanceof Error ? err.message.split('\nparams:')[0]!.slice(0, 200) : String(err).slice(0, 200);
  const cause =
    err instanceof Error && err.cause instanceof Error ? ` | causa: ${err.cause.message.slice(0, 200)}` : '';
  console.error(`[api] requestId=${ctx.requestId} erro interno: ${name}: ${message}${cause}`);
  return build(ctx, 500, {
    data: null,
    error: { code: 'internal_error', message: 'Algo deu errado no servidor. Tente novamente em instantes.' },
    requestId: ctx.requestId,
  });
}
