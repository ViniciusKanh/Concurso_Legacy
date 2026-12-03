import type { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = () =>
  new HttpError(401, 'unauthenticated', 'Sua sessão expirou. Entre novamente.');
export const forbidden = (msg = 'Acesso negado.') => new HttpError(403, 'forbidden', msg);
export const notFound = (msg = 'Recurso não encontrado.') => new HttpError(404, 'not_found', msg);

export function validationError(err: ZodError): HttpError {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    if (!fields[key]) fields[key] = issue.message;
  }
  return new HttpError(422, 'validation_error', 'Alguns campos precisam de atenção.', fields);
}
