import { z } from 'zod';
import { avatarSchema } from '../domain/avatar.js';
import { idSchema } from './common.js';

/** Salão dos Mestres (D024): contratos compartilhados entre cliente e servidor. */

export const TUTOR_NAME_MAX = 40;
export const TUTOR_EPITHET_MAX = 60;

/** Como o Mestre ensina (Estúdio do Mestre, D025): muda a instrução enviada ao modelo. */
export const TEACHING_LEVELS = {
  auto: 'Automático (pelo seu desempenho)',
  basico: 'Básico',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
} as const;
export const TEACHING_METHODS = {
  expositivo: 'Expositivo — explica e exemplifica',
  socratico: 'Socrático — conduz por perguntas',
  pratico: 'Prático — parte de questões de prova',
} as const;
export const TEACHING_LENGTHS = {
  curta: 'Respostas curtas',
  media: 'Respostas médias',
  detalhada: 'Respostas detalhadas',
} as const;
const keysOf = <T extends Record<string, unknown>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

export const teachingSchema = z.object({
  level: z.enum(keysOf(TEACHING_LEVELS)),
  method: z.enum(keysOf(TEACHING_METHODS)),
  length: z.enum(keysOf(TEACHING_LENGTHS)),
});
export type TeachingPrefs = z.infer<typeof teachingSchema>;
export const DEFAULT_TEACHING: TeachingPrefs = { level: 'auto', method: 'expositivo', length: 'media' };

/** Persona gerada pela IA (prompt `mestres-v2`). Os limites cortam respostas prolixas. */
export const tutorPersonaSchema = z.object({
  bio: z.string().trim().min(10).max(400),
  teachingStyle: z.string().trim().min(5).max(260),
  temperament: z.string().trim().min(2).max(100),
  catchphrase: z.string().trim().min(2).max(140),
  greeting: z.string().trim().min(5).max(260),
  /** Falas curtas usadas no salão (pré-geradas: animar o salão não gasta tokens). */
  ambientLines: z.array(z.string().trim().min(3).max(110)).min(2).max(8),
  /** Reações no duelo (acerto/erro do estudante). Opcionais: personas v1 usam o padrão. */
  winLine: z.string().trim().min(2).max(140).optional(),
  loseLine: z.string().trim().min(2).max(140).optional(),
  teaching: teachingSchema.optional(),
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
    /** Estúdio do Mestre: textos da persona (todos opcionais) e modo de ensino. */
    persona: z
      .object({
        temperament: z.string().trim().min(2, 'Descreva o temperamento.').max(100),
        catchphrase: z.string().trim().min(2, 'Escreva o bordão.').max(140),
        greeting: z.string().trim().min(5, 'Escreva a saudação.').max(260),
        bio: z.string().trim().min(10, 'A biografia precisa de ao menos 10 caracteres.').max(400),
        teachingStyle: z.string().trim().min(5, 'Descreva como ensina.').max(260),
        ambientLines: z
          .array(z.string().trim().min(3, 'Fala muito curta.').max(110, 'Até 110 caracteres por fala.'))
          .min(2, 'Ao menos 2 falas.')
          .max(8, 'No máximo 8 falas.'),
      })
      .partial()
      .optional(),
    teaching: teachingSchema.optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.epithet !== undefined ||
      v.avatar !== undefined ||
      v.persona !== undefined ||
      v.teaching !== undefined,
    { message: 'Nada para alterar.' },
  );
export type TutorUpdateInput = z.infer<typeof tutorUpdateSchema>;

/** Designar um Mestre já existente (reaproveitar) ou dispensar (tutorId nulo) de uma disciplina. */
export const assignSchema = z.object({ tutorId: idSchema.nullable() });

/** Questão do duelo devolvida pela IA (gabarito validado antes de salvar). */
export const duelQuestionSchema = z.object({
  topic: z.string().trim().min(2).max(160),
  statement: z.string().trim().min(10).max(900),
  options: z.array(z.string().trim().min(1).max(300)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(10).max(1200),
  provocation: z.string().trim().min(2).max(160).optional(),
});
export const duelAnswerSchema = z.object({ choice: z.number().int().min(0).max(3) });
