import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { profiles } from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { nowIso } from '../security/crypto.js';
import { audit } from './audit.js';
import type { ProfileDto } from '../../shared/api.js';
import {
  availabilitySchema,
  avatarSchema,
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

export function toProfileDto(row: ProfileRow): ProfileDto {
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
    avatar: parseJson<AvatarConfig>(row.avatarJson, avatarSchema),
    preferences: parseJson<Preferences>(row.preferencesJson, preferencesSchema) ?? DEFAULT_PREFERENCES,
    onboardingCompletedAt: row.onboardingCompletedAt,
  };
}

export async function getProfileRow(db: Db, userId: string): Promise<ProfileRow> {
  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!rows[0]) throw notFound('Perfil não encontrado.');
  return rows[0];
}

export async function getProfile(db: Db, userId: string): Promise<ProfileDto> {
  return toProfileDto(await getProfileRow(db, userId));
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

export async function setPreferences(db: Db, userId: string, prefs: Preferences): Promise<ProfileDto> {
  await db
    .update(profiles)
    .set({ preferencesJson: JSON.stringify(prefs), updatedAt: nowIso() })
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
