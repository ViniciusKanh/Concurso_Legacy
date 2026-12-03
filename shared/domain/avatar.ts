import { z } from 'zod';

/** Personalização do herói (cosmética: nunca altera notas, XP ou acesso a conteúdo). */
export const SKIN_TONES = {
  clara: ['Clara', '#f8d9bd', '#dba98a'],
  rosada: ['Rosada', '#f6c7b0', '#d99a83'],
  media: ['Média', '#f0c29a', '#c98f68'],
  oliva: ['Oliva', '#d9a873', '#b07e4c'],
  morena: ['Morena', '#c98e62', '#9c6741'],
  escura: ['Escura', '#8d5a3b', '#653c26'],
} as const;

export const HAIR_STYLES = {
  espetado: 'Espetado',
  curto: 'Curto',
  longo: 'Longo',
  rabo: 'Rabo de cavalo',
  coque: 'Coque',
  cacheado: 'Cacheado',
  raspado: 'Raspado',
} as const;

export const HAIR_COLORS = {
  castanho: ['Castanho', '#a86b35', '#7a4a24', '#4e2d14'],
  preto: ['Preto', '#4a3d5c', '#2f2638', '#17111f'],
  loiro: ['Loiro', '#ffe08a', '#e2b84f', '#a8822a'],
  ruivo: ['Ruivo', '#e07a45', '#c0562c', '#83351a'],
  grisalho: ['Grisalho', '#e6e6ee', '#b5b5c4', '#7d7d8f'],
  azul: ['Azul arcano', '#9fc6f2', '#5b8fd6', '#33599a'],
  rosa: ['Rosa', '#ffb3d1', '#e07aa8', '#a04a75'],
} as const;

export const EYE_COLORS = {
  castanho: ['Castanho', '#5c3a1a'],
  preto: ['Preto', '#1b1530'],
  azul: ['Azul', '#3f6fa8'],
  verde: ['Verde', '#2f7d55'],
  mel: ['Mel', '#a8822a'],
} as const;

export const OUTFITS = {
  cavaleiro: 'Cavaleiro',
  mago: 'Mago',
  guardiao: 'Guardião da Floresta',
  erudito: 'Erudito',
} as const;

export const OUTFIT_COLORS = {
  rubi: ['Rubi', '#f08f8b', '#D96C68', '#9c3b3b'],
  safira: ['Safira', '#a8cdf2', '#75A9DF', '#3f6fa8'],
  esmeralda: ['Esmeralda', '#97dcb0', '#65B987', '#2f7d55'],
  ametista: ['Ametista', '#cbb8f2', '#A48CD9', '#6b4fb0'],
  ouro: ['Ouro', '#ffe29a', '#E9B95E', '#9a6b25'],
  noite: ['Noite', '#5d6690', '#3b4266', '#232842'],
  pergaminho: ['Pergaminho', '#fffaf0', '#e7d6ae', '#b8a070'],
} as const;

export const ACCESSORIES = {
  nenhum: 'Nenhum',
  elmo: 'Elmo',
  chapeu: 'Chapéu de mago',
  louros: 'Coroa de louros',
  coroa: 'Coroa',
  oculos: 'Óculos',
  bandana: 'Bandana',
} as const;

export const ITEMS = {
  nenhum: 'Nenhum',
  espada: 'Espada',
  cajado: 'Cajado',
  livro: 'Livro',
  pena: 'Pena',
  escudo: 'Escudo',
} as const;

const keys = <T extends Record<string, unknown>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

export const avatarSchema = z.object({
  skin: z.enum(keys(SKIN_TONES)),
  hairStyle: z.enum(keys(HAIR_STYLES)),
  hairColor: z.enum(keys(HAIR_COLORS)),
  eyes: z.enum(keys(EYE_COLORS)),
  outfit: z.enum(keys(OUTFITS)),
  primary: z.enum(keys(OUTFIT_COLORS)),
  secondary: z.enum(keys(OUTFIT_COLORS)),
  cape: z.boolean(),
  accessory: z.enum(keys(ACCESSORIES)),
  item: z.enum(keys(ITEMS)),
});
export type AvatarConfig = z.infer<typeof avatarSchema>;

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: 'media',
  hairStyle: 'espetado',
  hairColor: 'castanho',
  eyes: 'castanho',
  outfit: 'cavaleiro',
  primary: 'rubi',
  secondary: 'safira',
  cape: true,
  accessory: 'nenhum',
  item: 'espada',
};

/** Aceita o formato antigo (v0.1: skin/hair/cape como cores) e devolve sempre o formato atual. */
export function normalizeAvatar(raw: unknown): AvatarConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = avatarSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const old = raw as Record<string, unknown>;
  const pick = <T extends Record<string, unknown>>(o: T, v: unknown, d: keyof T & string) =>
    typeof v === 'string' && v in o ? (v as keyof T & string) : d;
  const merged = {
    ...DEFAULT_AVATAR,
    skin: pick(SKIN_TONES, old.skin, DEFAULT_AVATAR.skin),
    hairColor: pick(HAIR_COLORS, old.hairColor ?? old.hair, DEFAULT_AVATAR.hairColor),
    primary: pick(OUTFIT_COLORS, old.primary ?? old.cape, DEFAULT_AVATAR.primary),
  };
  const again = avatarSchema.safeParse({
    ...merged,
    ...Object.fromEntries(Object.entries(old).filter(([k]) => k in DEFAULT_AVATAR && k !== 'cape')),
  });
  return again.success ? again.data : merged;
}

export function randomAvatar(rand: () => number = Math.random): AvatarConfig {
  const one = <T extends Record<string, unknown>>(o: T) => {
    const ks = Object.keys(o);
    return ks[Math.floor(rand() * ks.length)] as keyof T & string;
  };
  return {
    skin: one(SKIN_TONES),
    hairStyle: one(HAIR_STYLES),
    hairColor: one(HAIR_COLORS),
    eyes: one(EYE_COLORS),
    outfit: one(OUTFITS),
    primary: one(OUTFIT_COLORS),
    secondary: one(OUTFIT_COLORS),
    cape: rand() > 0.4,
    accessory: one(ACCESSORIES),
    item: one(ITEMS),
  };
}
