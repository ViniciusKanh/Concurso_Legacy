import { z } from 'zod';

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

export const avatarSchema = z.object({
  skin: z.enum(['clara', 'media', 'morena', 'escura']),
  hair: z.enum(['castanho', 'preto', 'loiro', 'ruivo', 'grisalho']),
  cape: z.enum(['rubi', 'safira', 'esmeralda', 'ametista']),
});
export type AvatarConfig = z.infer<typeof avatarSchema>;
export const DEFAULT_AVATAR: AvatarConfig = { skin: 'media', hair: 'castanho', cape: 'rubi' };

export const preferencesSchema = z.object({
  sound: z.boolean(),
  motion: z.enum(['system', 'reduced', 'full']),
  textSize: z.enum(['normal', 'large']),
  decorations: z.enum(['full', 'reduced']),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export const DEFAULT_PREFERENCES: Preferences = {
  sound: false,
  motion: 'system',
  textSize: 'normal',
  decorations: 'full',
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
