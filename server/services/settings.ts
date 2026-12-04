import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { systemSettings } from '../db/schema.js';
import { nowIso } from '../security/crypto.js';
import { audit } from './audit.js';

/** Chaves permitidas (lista fechada; nenhum segredo). */
export type SettingKey =
  'gemini.model' | 'gemini.fallbackModel' | 'gemini.contentModel' | 'gemini.tutorModel';

/** Papéis com modelo próprio: conteúdo (aulas, questões, estrutura, editais, provas, bancas) e tutoria (Oráculo). */
export type GeminiRole = 'content' | 'tutor';
export const ROLE_KEY: Record<GeminiRole, SettingKey> = {
  content: 'gemini.contentModel',
  tutor: 'gemini.tutorModel',
};

export async function getSetting(db: Db, key: SettingKey): Promise<string | null> {
  const rows = await db
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, key))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function deleteSetting(db: Db, key: SettingKey, actorId: string): Promise<void> {
  await db.delete(systemSettings).where(eq(systemSettings.key, key));
  await audit(db, { actorId, action: 'settings.cleared', resourceType: 'system_setting', resourceId: key });
}

export async function setSetting(db: Db, key: SettingKey, value: string, actorId: string): Promise<void> {
  const previous = await getSetting(db, key);
  await db
    .insert(systemSettings)
    .values({ key, value, updatedBy: actorId, updatedAt: nowIso() })
    .onConflictDoUpdate({
      target: systemSettings.key,
      set: { value, updatedBy: actorId, updatedAt: nowIso() },
    });
  await audit(db, {
    actorId,
    action: 'settings.updated',
    resourceType: 'system_setting',
    resourceId: key,
    metadata: { previous: previous ?? '', value },
  });
}

/** Modelo Gemini ativo: escolha do painel tem prioridade sobre GEMINI_MODEL. */
export async function getActiveGeminiModel(
  db: Db,
): Promise<{ model: string | null; source: 'painel' | 'env' | null }> {
  const fromDb = await getSetting(db, 'gemini.model');
  if (fromDb) return { model: fromDb, source: 'painel' };
  const fromEnv = process.env.GEMINI_MODEL?.trim();
  if (fromEnv) return { model: fromEnv, source: 'env' };
  return { model: null, source: null };
}

/** Modelo reserva: usado pelo Oráculo quando o ativo estiver sobrecarregado ou indisponível. */
export async function getFallbackGeminiModel(db: Db): Promise<string | null> {
  return getSetting(db, 'gemini.fallbackModel');
}

/**
 * Cadeia de modelos para um papel: [modelo do papel] → [modelo ativo] → [reserva], sem repetições.
 * Sem modelo de papel definido, usa o ativo (comportamento anterior).
 */
export async function getModelChain(db: Db, role: GeminiRole | null): Promise<string[]> {
  const roleModel = role ? await getSetting(db, ROLE_KEY[role]) : null;
  const active = (await getActiveGeminiModel(db)).model;
  const fallback = await getFallbackGeminiModel(db);
  return [...new Set([roleModel, active, fallback].filter((m): m is string => !!m))];
}

export async function getRoleModels(db: Db): Promise<Record<GeminiRole, string | null>> {
  return {
    content: await getSetting(db, 'gemini.contentModel'),
    tutor: await getSetting(db, 'gemini.tutorModel'),
  };
}
