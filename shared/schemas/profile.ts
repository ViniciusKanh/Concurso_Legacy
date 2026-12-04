import { z } from 'zod';
import { avatarSchema } from '../domain/avatar.js';

export const EDUCATION = {
  medio: 'Ensino médio',
  tecnico: 'Ensino técnico',
  superior_cursando: 'Ensino superior (cursando)',
  superior: 'Ensino superior completo',
  pos: 'Pós-graduação',
} as const;

export const EXPERIENCE = {
  iniciante: 'Estou começando agora',
  ja_estudei: 'Já estudei, mas nunca prestei prova',
  ja_prestei: 'Já prestei concursos',
  aprovado_anterior: 'Já fui aprovado(a) antes',
} as const;

export const INTEREST_AREAS = {
  administrativa: 'Administrativa',
  fiscal: 'Fiscal e tributária',
  policial: 'Policial e segurança',
  tribunais: 'Tribunais',
  controle: 'Controle e auditoria',
  legislativo: 'Legislativo',
  bancaria: 'Bancária',
  saude: 'Saúde',
  educacao: 'Educação',
  ti: 'Tecnologia da informação',
  outras: 'Outras',
} as const;

export const GOALS = {
  primeira_aprovacao: 'Conquistar minha primeira aprovação',
  mudar_carreira: 'Mudar de carreira',
  estabilidade: 'Buscar estabilidade',
  promocao: 'Avançar na carreira pública',
  outro: 'Outro objetivo',
} as const;

export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
] as const;

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;

const keysOf = <T extends Record<string, string>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

export const educationSchema = z.enum(keysOf(EDUCATION));
export const experienceSchema = z.enum(keysOf(EXPERIENCE));
export const interestSchema = z.enum(keysOf(INTEREST_AREAS));
export const goalSchema = z.enum(keysOf(GOALS));

/** Disponibilidade em minutos por dia da semana (0 = domingo). Zero = descanso, nunca punido. */
export const availabilitySchema = z.object({
  minutesByWeekday: z
    .array(z.number().int().min(0, 'Valor inválido.').max(720, 'Máximo de 12 horas por dia.'))
    .length(7),
});
export type Availability = z.infer<typeof availabilitySchema>;

import { appearanceFromLegacy, appearanceSchema, DEFAULT_APPEARANCE, parseAppearance } from './appearance.js';

export { avatarSchema, DEFAULT_AVATAR, normalizeAvatar, type AvatarConfig } from '../domain/avatar.js';

/** Garante a aparência v1: registros antigos (sem aparência ou com valor inválido) são migrados sem perder o resto. */
function withAppearance(v: unknown) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const o = v as Record<string, unknown>;
  return parseAppearance(o.appearance) ? o : { ...o, appearance: appearanceFromLegacy(o) };
}

export const preferencesSchema = z.preprocess(
  withAppearance,
  z.object({
    sound: z.boolean(),
    motion: z.enum(['system', 'reduced', 'full']),
    textSize: z.enum(['normal', 'large']),
    decorations: z.enum(['full', 'reduced']),
    /** Horário de início dos estudos (agenda do Meu Dia). */
    studyStart: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM.')
      .default('08:00'),
    /** Aparência v1 (tema, contraste, densidade, fonte, texturas, movimento, som). */
    appearance: appearanceSchema,
  }),
);
export type Preferences = z.infer<typeof preferencesSchema>;
export const DEFAULT_PREFERENCES: Preferences = {
  sound: false,
  motion: 'system',
  textSize: 'normal',
  decorations: 'full',
  studyStart: '08:00',
  appearance: DEFAULT_APPEARANCE,
};

export const profileUpdateSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Mínimo de 2 caracteres.').max(60, 'Máximo de 60 caracteres.'),
    education: educationSchema.nullable(),
    experience: experienceSchema.nullable(),
    interests: z.array(interestSchema).max(6, 'Escolha até 6 áreas.'),
    goal: goalSchema.nullable(),
    goalNote: z.string().trim().max(200, 'Máximo de 200 caracteres.').nullable(),
    timezone: z.string().trim().min(3).max(64),
    fullName: z.string().trim().max(120, 'Máximo de 120 caracteres.').nullable(),
    bio: z.string().trim().max(280, 'Máximo de 280 caracteres.').nullable(),
    city: z.string().trim().max(80, 'Máximo de 80 caracteres.').nullable(),
    state: z.enum(UFS).nullable(),
    occupation: z.string().trim().max(100, 'Máximo de 100 caracteres.').nullable(),
    studyField: z.string().trim().max(100, 'Máximo de 100 caracteres.').nullable(),
    avatarDisplay: z.enum(['avatar', 'photo']),
  })
  .partial();
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

export const onboardingSchema = z.object({
  displayName: z.string().trim().min(2, 'Mínimo de 2 caracteres.').max(60),
  education: educationSchema,
  experience: experienceSchema,
  interests: z.array(interestSchema).min(1, 'Escolha ao menos uma área.').max(6, 'Escolha até 6 áreas.'),
  availability: availabilitySchema,
  goal: goalSchema,
  goalNote: z.string().trim().max(200).nullable(),
  avatar: avatarSchema.nullable(),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;
