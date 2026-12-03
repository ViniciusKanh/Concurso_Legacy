import { z } from 'zod';
import { civilDateSchema } from './common.js';

export const POSITION_LEVELS = {
  medio: 'Nível médio',
  tecnico: 'Nível técnico',
  superior: 'Nível superior',
} as const;

export const contestCreateSchema = z.object({
  agency: z.string().trim().min(2, 'Informe o órgão ou instituição.').max(160),
  title: z.string().trim().max(160).nullable().optional(),
  positionName: z.string().trim().min(2, 'Informe o cargo pretendido.').max(160),
  level: z.enum(['medio', 'tecnico', 'superior']).nullable().optional(),
  boardName: z.string().trim().max(120).nullable().optional(),
  examDate: civilDateSchema.nullable().optional(),
  makePrimary: z.boolean().optional().default(true),
});
export type ContestCreateInput = z.input<typeof contestCreateSchema>;
