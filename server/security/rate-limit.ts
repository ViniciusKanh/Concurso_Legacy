import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { rateLimits } from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { hashToken } from './crypto.js';

/**
 * Rate limit de janela fixa persistido no banco (funciona entre instâncias serverless).
 * Chaves são hasheadas para não guardar e-mail/IP em claro.
 */
export async function consumeRateLimit(
  db: Db,
  rawKey: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const key = hashToken(`rl:${rawKey}`);
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  const rows = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStart} = ${windowStart} THEN ${rateLimits.count} + 1 ELSE 1 END`,
        windowStart: sql`${windowStart}`,
      },
    })
    .returning({ count: rateLimits.count });
  const count = rows[0]?.count ?? 1;
  if (count > limit) {
    throw new HttpError(429, 'rate_limited', 'Muitas tentativas. Aguarde alguns minutos e tente novamente.');
  }
}

export function clientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0]!.trim();
  return request.headers.get('x-real-ip') ?? 'unknown';
}
