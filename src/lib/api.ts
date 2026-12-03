import type { ApiEnvelope } from '@shared/api';

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public requestId?: string,
  ) {
    super(message);
  }
}

/**
 * Cliente HTTP da aplicação. Sempre same-origin, com cookie HttpOnly de sessão e o cabeçalho
 * anti-CSRF exigido pelo servidor. Nenhuma credencial é armazenada no navegador.
 */
export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = opts.method ?? (opts.body === undefined ? 'GET' : 'POST');
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'x-cl-request': '1',
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(
      0,
      'network_error',
      'Sem conexão com o servidor. Verifique sua internet e tente novamente.',
    );
  }
  let payload: ApiEnvelope<T> | null;
  try {
    payload = (await res.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }
  if (!res.ok || !payload || payload.error) {
    const e = payload?.error;
    throw new ApiRequestError(
      res.status,
      e?.code ?? 'http_error',
      e?.message ?? 'Não foi possível concluir a operação.',
      e?.fields,
      payload?.requestId,
    );
  }
  return payload.data;
}

export function errorMessage(err: unknown): string {
  return err instanceof ApiRequestError ? err.message : 'Ocorreu um erro inesperado.';
}

export function fieldErrors(err: unknown): Record<string, string> {
  return err instanceof ApiRequestError && err.fields ? err.fields : {};
}
