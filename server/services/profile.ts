import { eq, sql } from 'drizzle-orm';
import type { Appearance } from '../../shared/schemas/appearance.js';
import type { Db } from '../db/client.js';
import { profilePhotos, profiles } from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { nowIso } from '../security/crypto.js';
import { audit } from './audit.js';
import type { ProfileDto } from '../../shared/api.js';
import {
  availabilitySchema,
  normalizeAvatar,
  DEFAULT_PREFERENCES,
  onboardingSchema,
  preferencesSchema,
  type Availability,
  type AvatarConfig,
  type Preferences,
  type ProfileUpdate,
} from '../../shared/schemas/profile.js';

function parseJson<T>(
  raw: string | null,
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
): T | null {
  if (!raw) return null;
  try {
    const r = schema.safeParse(JSON.parse(raw));
    return r.success ? (r.data as T) : null;
  } catch {
    return null;
  }
}

type ProfileRow = typeof profiles.$inferSelect;

export function toProfileDto(row: ProfileRow, photoUpdatedAt: string | null = null): ProfileDto {
  let interests: string[] = [];
  try {
    const v = JSON.parse(row.interestsJson);
    if (Array.isArray(v)) interests = v.filter((x): x is string => typeof x === 'string');
  } catch {
    interests = [];
  }
  return {
    displayName: row.displayName,
    timezone: row.timezone,
    education: row.education,
    experience: row.experience,
    interests,
    goal: row.goal,
    goalNote: row.goalNote,
    availability: parseJson<Availability>(row.availabilityJson, availabilitySchema),
    avatar: (() => {
      try {
        return row.avatarJson ? normalizeAvatar(JSON.parse(row.avatarJson)) : null;
      } catch {
        return null;
      }
    })(),
    preferences: parseJson<Preferences>(row.preferencesJson, preferencesSchema) ?? DEFAULT_PREFERENCES,
    onboardingCompletedAt: row.onboardingCompletedAt,
    fullName: row.fullName,
    bio: row.bio,
    city: row.city,
    state: row.state,
    occupation: row.occupation,
    studyField: row.studyField,
    avatarDisplay: row.avatarDisplay,
    photoUpdatedAt,
  };
}

export async function getProfileRow(db: Db, userId: string): Promise<ProfileRow> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!rows[0]) throw notFound('Perfil não encontrado.');
  return rows[0];
}

export async function getProfile(db: Db, userId: string): Promise<ProfileDto> {
  const photo = await db
    .select({ updatedAt: profilePhotos.updatedAt })
    .from(profilePhotos)
    .where(eq(profilePhotos.userId, userId))
    .limit(1);
  return toProfileDto(await getProfileRow(db, userId), photo[0]?.updatedAt ?? null);
}

// ---------- Foto de perfil ----------
export const PHOTO_MAX_BYTES = 400 * 1024;
type PhotoMime = 'image/webp' | 'image/jpeg' | 'image/png';

/** Confere a assinatura real do arquivo (não confia no Content-Type enviado). */
export function sniffImage(buf: Uint8Array): PhotoMime | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => buf[i] === b))
    return 'image/png';
  if (
    buf.length >= 12 &&
    String.fromCharCode(...buf.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...buf.slice(8, 12)) === 'WEBP'
  )
    return 'image/webp';
  return null;
}

export async function setPhoto(
  db: Db,
  userId: string,
  buf: Uint8Array,
  declared: string,
): Promise<ProfileDto> {
  const mime = sniffImage(buf);
  if (!mime || mime !== declared.split(';')[0]!.trim()) {
    throw new HttpError(415, 'invalid_image', 'Envie uma imagem PNG, JPEG ou WebP válida.');
  }
  if (buf.length > PHOTO_MAX_BYTES)
    throw new HttpError(413, 'image_too_large', 'Imagem muito grande (máximo de 400 KB).');
  const row = { mime, data: Buffer.from(buf), bytes: buf.length, updatedAt: nowIso() };
  await db
    .insert(profilePhotos)
    .values({ userId, ...row })
    .onConflictDoUpdate({ target: profilePhotos.userId, set: row });
  await db
    .update(profiles)
    .set({ avatarDisplay: 'photo', updatedAt: nowIso() })
    .where(eq(profiles.userId, userId));
  await audit(db, {
    actorId: userId,
    action: 'profile.photo_updated',
    resourceType: 'profile',
    resourceId: userId,
    metadata: { bytes: buf.length, mime },
  });
  return getProfile(db, userId);
}

export async function getPhoto(
  db: Db,
  userId: string,
): Promise<{ mime: string; data: Buffer; updatedAt: string } | null> {
  const rows = await db.select().from(profilePhotos).where(eq(profilePhotos.userId, userId)).limit(1);
  return rows[0] ? { mime: rows[0].mime, data: rows[0].data, updatedAt: rows[0].updatedAt } : null;
}

export async function deletePhoto(db: Db, userId: string): Promise<ProfileDto> {
  await db.delete(profilePhotos).where(eq(profilePhotos.userId, userId));
  await db
    .update(profiles)
    .set({ avatarDisplay: 'avatar', updatedAt: nowIso() })
    .where(eq(profiles.userId, userId));
  await audit(db, {
    actorId: userId,
    action: 'profile.photo_removed',
    resourceType: 'profile',
    resourceId: userId,
  });
  return getProfile(db, userId);
}

function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function updateProfile(db: Db, userId: string, input: ProfileUpdate): Promise<ProfileDto> {
  if (input.timezone !== undefined && !isValidTimezone(input.timezone)) {
    throw new HttpError(422, 'validation_error', 'Fuso horário inválido.', {
      timezone: 'Fuso horário inválido.',
    });
  }
  const set: Partial<typeof profiles.$inferInsert> = { updatedAt: nowIso() };
  if (input.displayName !== undefined) set.displayName = input.displayName;
  if (input.education !== undefined) set.education = input.education;
  if (input.experience !== undefined) set.experience = input.experience;
  if (input.interests !== undefined) set.interestsJson = JSON.stringify([...new Set(input.interests)]);
  if (input.goal !== undefined) set.goal = input.goal;
  if (input.goalNote !== undefined) set.goalNote = input.goalNote || null;
  if (input.timezone !== undefined) set.timezone = input.timezone;
  const optional = ['fullName', 'bio', 'city', 'occupation', 'studyField'] as const;
  for (const k of optional) if (input[k] !== undefined) set[k] = input[k] || null;
  if (input.state !== undefined) set.state = input.state;
  if (input.avatarDisplay !== undefined) {
    if (input.avatarDisplay === 'photo') {
      const has = await db
        .select({ u: profilePhotos.userId })
        .from(profilePhotos)
        .where(eq(profilePhotos.userId, userId))
        .limit(1);
      if (!has[0])
        throw new HttpError(422, 'no_photo', 'Envie uma foto antes de exibi-la.', {
          avatarDisplay: 'Sem foto.',
        });
    }
    set.avatarDisplay = input.avatarDisplay;
  }
  await db.update(profiles).set(set).where(eq(profiles.userId, userId));
  await audit(db, {
    actorId: userId,
    action: 'profile.updated',
    resourceType: 'profile',
    resourceId: userId,
    metadata: { fields: Object.keys(input).join(',') },
  });
  return getProfile(db, userId);
}

export async function setAvailability(
  db: Db,
  userId: string,
  availability: Availability,
): Promise<ProfileDto> {
  await db
    .update(profiles)
    .set({ availabilityJson: JSON.stringify(availability), updatedAt: nowIso() })
    .where(eq(profiles.userId, userId));
  await audit(db, {
    actorId: userId,
    action: 'profile.availability_updated',
    resourceType: 'profile',
    resourceId: userId,
  });
  return getProfile(db, userId);
}

export async function setAvatar(db: Db, userId: string, avatar: AvatarConfig): Promise<ProfileDto> {
  await db
    .update(profiles)
    .set({ avatarJson: JSON.stringify(avatar), updatedAt: nowIso() })
    .where(eq(profiles.userId, userId));
  return getProfile(db, userId);
}

/**
 * Atualiza só a aparência, numa única instrução (json_set), sem tocar nas demais preferências.
 * Registros antigos sem JSON válido recebem as preferências padrão antes.
 */
export async function setAppearance(db: Db, userId: string, appearance: Appearance): Promise<ProfileDto> {
  await getProfile(db, userId);
  await db
    .update(profiles)
    .set({
      preferencesJson: sql`json_set(case when json_valid(${profiles.preferencesJson}) then ${profiles.preferencesJson} else ${JSON.stringify(DEFAULT_PREFERENCES)} end, '$.appearance', json(${JSON.stringify(appearance)}))`,
      updatedAt: nowIso(),
    })
    .where(eq(profiles.userId, userId));
  return getProfile(db, userId);
}

/**
 * Preferências gerais. A aparência NÃO muda por aqui (só por setAppearance): o valor salvo é preservado,
 * evitando que uma cópia antiga enviada por outra tela desfaça um tema recém-escolhido.
 */
export async function setPreferences(db: Db, userId: string, prefs: Preferences): Promise<ProfileDto> {
  const current = await getProfile(db, userId);
  const merged: Preferences = { ...prefs, appearance: current.preferences.appearance };
  await db
    .update(profiles)
    .set({ preferencesJson: JSON.stringify(merged), updatedAt: nowIso() })
    .where(eq(profiles.userId, userId));
  return getProfile(db, userId);
}

/** Conclui o onboarding validando, no servidor, que os dados obrigatórios foram persistidos. */
export async function completeOnboarding(db: Db, userId: string): Promise<ProfileDto> {
  const p = await getProfile(db, userId);
  const check = onboardingSchema.safeParse({
    displayName: p.displayName,
    education: p.education,
    experience: p.experience,
    interests: p.interests,
    availability: p.availability,
    goal: p.goal,
    goalNote: p.goalNote,
    avatar: p.avatar,
  });
  if (!check.success) {
    const fields: Record<string, string> = {};
    for (const i of check.error.issues) fields[String(i.path[0] ?? '_')] = 'Etapa incompleta.';
    throw new HttpError(422, 'onboarding_incomplete', 'Ainda faltam etapas do diagnóstico inicial.', fields);
  }
  if (!p.onboardingCompletedAt) {
    await db
      .update(profiles)
      .set({ onboardingCompletedAt: nowIso(), updatedAt: nowIso() })
      .where(eq(profiles.userId, userId));
    await audit(db, {
      actorId: userId,
      action: 'onboarding.completed',
      resourceType: 'profile',
      resourceId: userId,
    });
  }
  return getProfile(db, userId);
}
