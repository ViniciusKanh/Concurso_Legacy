import type { Db } from '../db/client.js';
import { aiUsage } from '../db/schema.js';
import { newId } from '../security/crypto.js';

export async function recordUsage(
  db: Db,
  u: {
    userId: string | null;
    provider: 'gemini' | 'youtube' | 'wikipedia';
    operation: string;
    model?: string | null;
    inputTokens?: number | null;
    outputTokens?: number | null;
    thoughtsTokens?: number | null;
    quotaUnits?: number | null;
    status: 'ok' | 'error';
    errorCode?: string | null;
    latencyMs: number;
  },
): Promise<void> {
  await db.insert(aiUsage).values({
    id: newId(),
    userId: u.userId,
    provider: u.provider,
    operation: u.operation,
    model: u.model ?? null,
    inputTokens: u.inputTokens ?? null,
    outputTokens: u.outputTokens ?? null,
    thoughtsTokens: u.thoughtsTokens ?? null,
    quotaUnits: u.quotaUnits ?? null,
    status: u.status,
    errorCode: u.errorCode ?? null,
    latencyMs: u.latencyMs,
  });
}
