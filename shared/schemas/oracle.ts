import { z } from 'zod';
import { idSchema } from './common.js';

export const ORACLE_MESSAGE_MAX = 2000;

export const oracleSendSchema = z.object({
  conversationId: idSchema.optional(),
  /** Disciplina do programa aprovado em foco (contexto ativo). */
  subjectId: idSchema.optional(),
  /** Conversa com um Mestre do Salão (D024) em vez do Oráculo. */
  tutorId: idSchema.optional(),
  content: z
    .string({ error: 'Escreva sua pergunta.' })
    .trim()
    .min(2, 'Escreva sua pergunta.')
    .max(ORACLE_MESSAGE_MAX, `Limite de ${ORACLE_MESSAGE_MAX} caracteres por mensagem.`),
});
export type OracleSendInput = z.infer<typeof oracleSendSchema>;
