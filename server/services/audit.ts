import type { Db } from '../db/client.js';
import { auditEvents } from '../db/schema.js';
import { newId } from '../security/crypto.js';

/** Registra auditoria. Metadados nunca devem conter senhas, tokens, e-mails ou conteúdo do usuário. */
export async function audit(
  db: Db,
  e: {
    actorId: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    metadata?: Record<string, string | number | boolean>;
  },
): Promise<void> {
  await db.insert(auditEvents).values({
    id: newId(),
    actorId: e.actorId,
    action: e.action,
    resourceType: e.resourceType,
    resourceId: e.resourceId ?? null,
    metadataJson: JSON.stringify(e.metadata ?? {}),
  });
}
