/**
 * Rotina diária de retenção e limpeza (Vercel Cron → GET /api/cron/daily, ou botão no Painel Admin).
 * Política (documentada na Política de Privacidade):
 * - PDF do edital: apagado N dias após a última atualização (padrão 90, configurável); os dados extraídos ficam.
 * - Uploads abandonados (edital/prova em "enviando" há mais de 2 dias): apagados.
 * - Sessões e links (verificação/redefinição) expirados; janelas antigas de rate limit.
 * - Registros de uso da IA com mais de 400 dias; erros resolvidos com mais de 90 dias.
 */
import { and, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  authTokens,
  aiUsage,
  editais,
  editalChunks,
  errorEvents,
  pastExamChunks,
  pastExams,
  rateLimits,
  sessions,
} from '../db/schema.js';
import { nowIso } from '../security/crypto.js';
import { getPlatformSettings, num } from './platform.js';

const DAY = 86400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

export interface CleanupResult {
  editalPdfsPurged: number;
  abandonedUploads: number;
  sessions: number;
  tokens: number;
  rateLimits: number;
  aiUsage: number;
  errors: number;
  ranAt: string;
}

export async function runDailyCleanup(db: Db): Promise<CleanupResult> {
  const s = await getPlatformSettings(db);
  const days = Math.max(7, num(s, 'retention.editalPdfDays'));
  const now = nowIso();

  // 1) PDFs de editais além do prazo (mantém a extração aprovada).
  const old = await db
    .select({ id: editais.id })
    .from(editais)
    .where(
      and(
        isNull(editais.pdfPurgedAt),
        lt(editais.updatedAt, ago(days)),
        inArray(editais.status, ['approved', 'review', 'failed', 'canceled', 'ready']),
      ),
    );
  for (const e of old) {
    await db.delete(editalChunks).where(eq(editalChunks.editalId, e.id));
    await db.update(editais).set({ pdfPurgedAt: now }).where(eq(editais.id, e.id));
  }

  // 2) Envios abandonados.
  const abE = await db
    .select({ id: editais.id })
    .from(editais)
    .where(and(eq(editais.status, 'uploading'), lt(editais.updatedAt, ago(2))));
  for (const e of abE) {
    await db.delete(editalChunks).where(eq(editalChunks.editalId, e.id));
    await db
      .update(editais)
      .set({ status: 'canceled', pdfPurgedAt: now, error: 'Envio não concluído em 2 dias.', updatedAt: now })
      .where(eq(editais.id, e.id));
  }
  const abP = await db
    .select({ id: pastExams.id })
    .from(pastExams)
    .where(and(inArray(pastExams.status, ['uploading', 'ready', 'failed']), lt(pastExams.updatedAt, ago(2))));
  for (const p of abP) await db.delete(pastExamChunks).where(eq(pastExamChunks.examId, p.id));

  // 3) Sessões, links e rate limit.
  const ses = await db.delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id });
  const tok = await db
    .delete(authTokens)
    .where(lt(authTokens.expiresAt, ago(7)))
    .returning({ id: authTokens.id });
  const rl = await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, Math.floor(Date.now() / 1000) - 2 * 86400))
    .returning({ k: rateLimits.key });

  // 4) Registros técnicos antigos.
  const au = await db
    .delete(aiUsage)
    .where(lt(aiUsage.createdAt, ago(400)))
    .returning({ id: aiUsage.id });
  const er = await db
    .delete(errorEvents)
    .where(and(sql`${errorEvents.resolvedAt} is not null`, lt(errorEvents.lastAt, ago(90))))
    .returning({ f: errorEvents.fingerprint });

  return {
    editalPdfsPurged: old.length,
    abandonedUploads: abE.length + abP.length,
    sessions: ses.length,
    tokens: tok.length,
    rateLimits: rl.length,
    aiUsage: au.length,
    errors: er.length,
    ranAt: now,
  };
}
