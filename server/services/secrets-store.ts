import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { appSecrets } from '../db/schema.js';
import { decryptSecret, encryptSecret } from '../security/secrets.js';
import { nowIso } from '../security/crypto.js';
import { audit } from './audit.js';

/** Segredos que podem ser gerenciados pelo painel. Credenciais do Turso e AUTH_SECRET ficam só no ambiente. */
export const MANAGED_SECRETS = [
  'GEMINI_API_KEY',
  'YOUTUBE_API_KEY',
  'GMAIL_APP_PASSWORD',
  'TURNSTILE_SECRET_KEY',
] as const;
export type ManagedSecret = (typeof MANAGED_SECRETS)[number];

export function isManagedSecret(name: string): name is ManagedSecret {
  return (MANAGED_SECRETS as readonly string[]).includes(name);
}

export interface SecretStatus {
  name: ManagedSecret;
  source: 'painel' | 'env' | null;
  last4: string | null;
  updatedAt: string | null;
  /** false quando há valor no painel que não pode mais ser decifrado. */
  readable: boolean;
}

export async function setSecret(db: Db, name: ManagedSecret, value: string, actorId: string): Promise<void> {
  const enc = encryptSecret(value);
  const row = { ...enc, last4: value.slice(-4), updatedBy: actorId, updatedAt: nowIso() };
  await db
    .insert(appSecrets)
    .values({ name, ...row })
    .onConflictDoUpdate({ target: appSecrets.name, set: row });
  // Auditoria sem o valor nem os últimos dígitos.
  await audit(db, { actorId, action: 'secret.updated', resourceType: 'app_secret', resourceId: name });
}

export async function deleteSecret(db: Db, name: ManagedSecret, actorId: string): Promise<void> {
  await db.delete(appSecrets).where(eq(appSecrets.name, name));
  await audit(db, { actorId, action: 'secret.removed', resourceType: 'app_secret', resourceId: name });
}

/** Valor efetivo: painel (decifrado) tem prioridade; senão, variável de ambiente. */
export async function getSecretValue(db: Db, name: ManagedSecret): Promise<string | null> {
  const rows = await db.select().from(appSecrets).where(eq(appSecrets.name, name)).limit(1);
  if (rows[0]) {
    const plain = decryptSecret(rows[0]);
    if (plain) return plain;
    console.warn(
      `[secrets] ${name} salvo no painel não pôde ser decifrado; usando variável de ambiente, se houver.`,
    );
  }
  const env = process.env[name]?.trim();
  return env || null;
}

export async function getSecretStatus(db: Db, name: ManagedSecret): Promise<SecretStatus> {
  const rows = await db.select().from(appSecrets).where(eq(appSecrets.name, name)).limit(1);
  const row = rows[0];
  if (row) {
    const readable = decryptSecret(row) !== null;
    if (readable || !process.env[name]?.trim())
      return { name, source: 'painel', last4: row.last4, updatedAt: row.updatedAt, readable };
  }
  const env = process.env[name]?.trim();
  if (env) return { name, source: 'env', last4: env.slice(-4), updatedAt: null, readable: true };
  return { name, source: null, last4: null, updatedAt: null, readable: row ? false : true };
}

/**
 * Recifra com a SECRETS_ENCRYPTION_KEY os segredos salvos com a chave derivada do AUTH_SECRET.
 * Necessário antes de usar o mesmo banco em outro ambiente (ex.: Vercel) com outro AUTH_SECRET.
 * Retorna quantos foram migrados e quais não puderam ser lidos.
 */
export async function rekeySecrets(db: Db): Promise<{ migrated: string[]; unreadable: string[] }> {
  if (!process.env.SECRETS_ENCRYPTION_KEY?.trim())
    throw new Error('Defina SECRETS_ENCRYPTION_KEY antes de recifrar.');
  const rows = await db.select().from(appSecrets);
  const migrated: string[] = [];
  const unreadable: string[] = [];
  for (const row of rows) {
    if (row.keySource === 'dedicated' && decryptSecret(row) !== null) continue;
    const plain = decryptSecret(row);
    if (!plain) {
      unreadable.push(row.name);
      continue;
    }
    const enc = encryptSecret(plain);
    await db
      .update(appSecrets)
      .set({ ...enc })
      .where(eq(appSecrets.name, row.name));
    migrated.push(row.name);
  }
  return { migrated, unreadable };
}
