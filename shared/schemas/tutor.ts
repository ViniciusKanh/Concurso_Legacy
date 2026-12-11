import { z } from 'zod';
import { avatarSchema } from '../domain/avatar.js';
import { idSchema } from './common.js';

/** Salão dos Mestres (D024): contratos compartilhados entre cliente e servidor. */

export const TUTOR_NAME_MAX = 40;
export const TUTOR_EPITHET_MAX = 60;

/** Persona gerada pela IA (prompt `mestres-v1`). Os limites cortam respostas prolixas. */
export const tutorPersonaSchema = z.object({
  bio: z.string().trim().min(10).max(400),
  teachingStyle: z.string().trim().min(5).max(260),
  temperament: z.string().trim().min(2).max(100),
  catchphrase: z.string().trim().min(2).max(140),
  greeting: z.string().trim().min(5).max(260),
  /** Falas curtas usadas no salão (pré-geradas: animar o salão não gasta tokens). */
  ambientLines: z.array(z.string().trim().min(3).max(110)).min(2).max(6),
});
export type TutorPersona = z.infer<typeof tutorPersonaSchema>;

/** Um item da resposta da IA: índice da disciplina + persona + aparência (só valores do catálogo). */
export const generatedTutorSchema = tutorPersonaSchema.extend({
  index: z.number().int().min(0),
  name: z.string().trim().min(2).max(TUTOR_NAME_MAX),
  epithet: z.string().trim().min(2).max(TUTOR_EPITHET_MAX),
  avatar: avatarSchema,
});

export const convokeSchema = z.object({
  positionId: idSchema,
  /** Criar Mestres NOVOS só para estas disciplinas, sem reaproveitar (ex.: a sugestão não serviu). */
  newFor: z.array(idSchema).min(1).max(40).optional(),
});

export const tutorUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'O nome precisa de ao menos 2 letras.')
      .max(TUTOR_NAME_MAX, `Até ${TUTOR_NAME_MAX} caracteres.`)
      .optional(),
    epithet: z
      .string()
      .trim()
      .min(2, 'O título precisa de ao menos 2 letras.')
      .max(TUTOR_EPITHET_MAX, `Até ${TUTOR_EPITHET_MAX} caracteres.`)
      .optional(),
    avatar: avatarSchema.optional(),
  })
  .refine((v) => v.name !== undefined || v.epithet !== undefined || v.avatar !== undefined, {
    message: 'Nada para alterar.',
  });
export type TutorUpdateInput = z.infer<typeof tutorUpdateSchema>;

/** Designar um Mestre já existente (reaproveitar) ou dispensar (tutorId nulo) de uma disciplina. */
export const assignSchema = z.object({ tutorId: idSchema.nullable() });
