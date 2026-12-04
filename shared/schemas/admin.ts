import { z } from 'zod';

export const geminiModelIdSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/^models\//, ''))
  .pipe(z.string().regex(/^[a-zA-Z0-9.\-_]{2,120}$/, 'Identificador de modelo inválido.'));

export const setGeminiModelSchema = z.object({ model: geminiModelIdSchema });
export const setGeminiFallbackSchema = z.object({ model: geminiModelIdSchema.nullable() });

export const geminiTestSchema = z.object({
  prompt: z.string().trim().min(1, 'Escreva um prompt.').max(2000, 'Máximo de 2.000 caracteres.'),
  model: geminiModelIdSchema.optional(),
  maxOutputTokens: z.number().int().min(16).max(2048).optional().default(512),
});

export const geminiConfigTestSchema = z.object({ model: geminiModelIdSchema.optional() });

export const youtubeSearchSchema = z.object({
  q: z.string().trim().min(2, 'Digite ao menos 2 caracteres.').max(150, 'Máximo de 150 caracteres.'),
  maxResults: z.number().int().min(1).max(10).optional().default(5),
  embeddableOnly: z.boolean().optional().default(true),
});

export const secretValueSchema = z.object({
  // Espaços são removidos (a senha de app do Gmail é exibida em grupos de 4 letras).
  value: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .pipe(
      z
        .string()
        .min(10, 'Chave muito curta.')
        .max(400, 'Chave muito longa.')
        .regex(/^[\x21-\x7E]+$/, 'A chave não pode conter caracteres especiais invisíveis.'),
    ),
});
