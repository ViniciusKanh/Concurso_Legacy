/**
 * Monitoramento sem fornecedor externo: erros 5xx do servidor e erros do navegador são agrupados por
 * assinatura (rota + tipo + início da mensagem, sem dados pessoais) em error_events. Um alerta por e-mail
 * vai para o endereço de contato configurado no painel, no máximo 1 vez por hora por assinatura.
 */
import { createHash } from 'node:crypto';
import { desc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { errorEvents, users } from '../db/schema.js';
import { nowIso } from '../security/crypto.js';
import { sendEmail } from '../auth/email.js';
import { getPlatformSettings } from './platform.js';

const ALERT_EVERY_MS = 60 * 60 * 1000;

/** Remove e-mails, números longos e tokens da mensagem antes de guardar. */
export function scrub(msg: string): string {
  return msg
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '<token>')
    .replace(/\d{5,}/g, '<n>')
    .slice(0, 300);
}

/** Normaliza IDs na rota para agrupar (/api/lessons/abc123 → /api/lessons/:id). */
export function normalizeRoute(path: string): string {
  return path
    .split('?')[0]!
    .replace(/\/[0-9a-f-]{16,}|\/[A-Za-z0-9_-]{20,}/gi, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:n')
    .slice(0, 160);
}

export async function recordError(
  db: Db,
  e: { source: 'server' | 'client'; route: string; code: string; message: string },
): Promise<void> {
  try {
    const route = normalizeRoute(e.route);
    const message = scrub(e.message);
    const fingerprint = createHash('sha256')
      .update(`${e.source}|${route}|${e.code}|${message.slice(0, 80)}`)
      .digest('hex')
      .slice(0, 32);
    const now = nowIso();
    const rows = await db
      .insert(errorEvents)
      .values({
        fingerprint,
        source: e.source,
        route,
        code: e.code.slice(0, 80),
        message,
        firstAt: now,
        lastAt: now,
      })
      .onConflictDoUpdate({
        target: errorEvents.fingerprint,
        set: { count: sql`${errorEvents.count} + 1`, lastAt: now, message, resolvedAt: null },
      })
      .returning();
    const ev = rows[0];
    if (
      e.source === 'server' &&
      ev &&
      (!ev.alertedAt || Date.now() - Date.parse(ev.alertedAt) > ALERT_EVERY_MS)
    ) {
      await db.update(errorEvents).set({ alertedAt: now }).where(eq(errorEvents.fingerprint, fingerprint));
      await alertAdmin(db, `Erro no servidor (${ev.count}x): ${route}\n${ev.code}: ${message}`);
    }
  } catch (err) {
    // O monitoramento nunca derruba a requisição.
    console.warn('[monitoring] não foi possível registrar o erro', err instanceof Error ? err.message : '');
  }
}

async function alertAdmin(db: Db, text: string) {
  const s = await getPlatformSettings(db);
  let to = s['legal.contactEmail'];
  if (!to) {
    const a = await db.select({ email: users.email }).from(users).where(eq(users.role, 'admin')).limit(1);
    to = a[0]?.email ?? '';
  }
  if (!to) return;
  await sendEmail(db, { to, kind: 'alert', subject: 'Alerta — Concurso Legacy', text });
}

export async function listErrors(db: Db, includeResolved = false) {
  const q = db.select().from(errorEvents);
  const rows = await (includeResolved ? q : q.where(isNull(errorEvents.resolvedAt)))
    .orderBy(desc(errorEvents.lastAt))
    .limit(100);
  return rows;
}

export async function resolveError(db: Db, fingerprint: string) {
  await db.update(errorEvents).set({ resolvedAt: nowIso() }).where(eq(errorEvents.fingerprint, fingerprint));
}
