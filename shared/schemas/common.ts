import { z } from 'zod';

export const emailSchema = z
  .string({ error: 'Informe o e-mail.' })
  .trim()
  .min(3, 'Informe o e-mail.')
  .max(254, 'E-mail muito longo.')
  .email('E-mail inválido.')
  .transform((v) => v.toLowerCase());

/** Data civil (sem fuso) no formato AAAA-MM-DD, usada para datas de prova. */
export const civilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD.')
  .refine((v) => {
    const [y, m, d] = v.split('-').map(Number) as [number, number, number];
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, 'Data inexistente.');

export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{10,64}$/, 'Identificador inválido.');
