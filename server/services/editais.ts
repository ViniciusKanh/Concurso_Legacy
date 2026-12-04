/**
 * Arquivo Real — importação e leitura de editais (09_PROCESSAMENTO_EDITAIS.md).
 * Executor em etapas idempotentes e retomáveis, acionadas pelo cliente e persistidas no banco:
 *   uploading → ready (validado) → extracting → review (conferência humana) → approved
 * Falhas ficam em "failed" com a mensagem e podem ser retomadas. Nada é publicado sem aprovação.
 */
import { resolveGeminiKey } from './ai-access.js';
import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, lt, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  contests,
  editalChunks,
  editais,
  positions,
  profiles,
  syllabusSubjects,
  syllabusTopics,
} from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { deleteFile, generate, GeminiError, uploadFile, type GenerateResult } from '../ai/gemini.js';
import { buildEscribaPrompt, ESCRIBA_PROMPT_VERSION, parseExtraction } from '../ai/escriba.js';
import { fetchPdf, isPdf } from '../research/fetch-pdf.js';
import { getModelChain } from './settings.js';
import { recordUsage } from './usage.js';
import { audit } from './audit.js';
import { findOwnedPosition } from './contests.js';
import { purgeSubjects } from './academia.js';
import {
  EDITAL_CHUNK_BYTES,
  EDITAL_MAX_BYTES,
  extractionSchema,
  type EditalExtraction,
} from '../../shared/schemas/edital.js';
import type { EditalDetailDto, EditalSummaryDto, SyllabusDto } from '../../shared/api.js';

/** Extração considerada travada (ex.: função encerrada) após este tempo; pode ser retomada. */
const STALE_EXTRACTION_MS = 6 * 60 * 1000;
const EXTRACT_MAX_OUTPUT_TOKENS = 32_768;

type EditalRow = typeof editais.$inferSelect;

async function ownedEdital(db: Db, userId: string, id: string): Promise<EditalRow> {
  const rows = await db
    .select()
    .from(editais)
    .where(and(eq(editais.id, id), eq(editais.ownerId, userId)))
    .limit(1);
  if (!rows[0]) throw notFound('Edital não encontrado.');
  return rows[0];
}

async function contestLabel(db: Db, positionId: string): Promise<string> {
  const r = await db
    .select({ agency: contests.agency, name: positions.name })
    .from(positions)
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(eq(positions.id, positionId))
    .limit(1);
  return r[0] ? `${r[0].agency} — ${r[0].name}` : '—';
}

async function chunkCount(db: Db, id: string): Promise<number> {
  const rows = await db
    .select({ idx: editalChunks.idx })
    .from(editalChunks)
    .where(eq(editalChunks.editalId, id));
  return rows.length;
}

async function toSummary(db: Db, r: EditalRow): Promise<EditalSummaryDto> {
  return {
    id: r.id,
    positionId: r.positionId,
    contestLabel: await contestLabel(db, r.positionId),
    source: r.source,
    sourceUrl: r.sourceUrl,
    fileName: r.fileName,
    sizeBytes: r.sizeBytes,
    status: r.status,
    isCurrent: r.isCurrent,
    positionHint: r.positionHint,
    uploadedChunks: r.status === 'uploading' ? await chunkCount(db, r.id) : r.totalChunks,
    totalChunks: r.totalChunks,
    attempts: r.attempts,
    error: r.error,
    model: r.model,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    approvedAt: r.approvedAt,
    pdfPurgedAt: r.pdfPurgedAt,
  };
}

async function toDetail(db: Db, r: EditalRow): Promise<EditalDetailDto> {
  let extraction: EditalExtraction | null = null;
  if (r.extractionJson) {
    const parsed = extractionSchema.safeParse(JSON.parse(r.extractionJson));
    extraction = parsed.success ? parsed.data : null;
  }
  return { ...(await toSummary(db, r)), extraction, approvedPositionIndex: r.approvedPositionIndex };
}

export async function listEditais(db: Db, userId: string): Promise<EditalSummaryDto[]> {
  const rows = await db
    .select()
    .from(editais)
    .where(eq(editais.ownerId, userId))
    .orderBy(desc(editais.createdAt))
    .limit(50);
  return Promise.all(rows.map((r) => toSummary(db, r)));
}

export async function getEdital(db: Db, userId: string, id: string): Promise<EditalDetailDto> {
  return toDetail(db, await ownedEdital(db, userId, id));
}

async function defaultHint(
  db: Db,
  positionId: string,
  given: string | null | undefined,
): Promise<string | null> {
  if (given?.trim()) return given.trim();
  const p = await db
    .select({ name: positions.name })
    .from(positions)
    .where(eq(positions.id, positionId))
    .limit(1);
  return p[0]?.name ?? null;
}

// ---------- Etapa 1a: envio em pedaços ----------
export async function createUpload(
  db: Db,
  userId: string,
  input: {
    positionId: string;
    fileName: string;
    sizeBytes: number;
    sha256: string;
    isCurrent: boolean;
    positionHint?: string | null;
  },
): Promise<EditalSummaryDto> {
  await findOwnedPosition(db, userId, input.positionId);
  const id = newId();
  const now = nowIso();
  await db.insert(editais).values({
    id,
    ownerId: userId,
    positionId: input.positionId,
    source: 'upload',
    fileName: input.fileName.replace(/[^\p{L}\p{N}.\- _()]+/gu, '_').slice(0, 160),
    sizeBytes: input.sizeBytes,
    sha256: input.sha256,
    totalChunks: Math.ceil(input.sizeBytes / EDITAL_CHUNK_BYTES),
    status: 'uploading',
    isCurrent: input.isCurrent,
    positionHint: await defaultHint(db, input.positionId, input.positionHint),
    updatedAt: now,
  });
  await audit(db, {
    actorId: userId,
    action: 'edital.upload_started',
    resourceType: 'edital',
    resourceId: id,
  });
  return toSummary(db, await ownedEdital(db, userId, id));
}

export async function putChunk(db: Db, userId: string, id: string, idx: number, bytes: Uint8Array) {
  const e = await ownedEdital(db, userId, id);
  if (e.status !== 'uploading')
    throw new HttpError(409, 'invalid_state', 'Este edital não está recebendo arquivo.');
  if (!Number.isInteger(idx) || idx < 0 || idx >= e.totalChunks)
    throw new HttpError(422, 'invalid_chunk', 'Parte inválida.');
  const expected = idx === e.totalChunks - 1 ? e.sizeBytes - idx * EDITAL_CHUNK_BYTES : EDITAL_CHUNK_BYTES;
  if (bytes.byteLength !== expected)
    throw new HttpError(422, 'invalid_chunk', 'Tamanho da parte não confere.');
  const data = Buffer.from(bytes);
  // Idempotente: reenviar a mesma parte substitui a anterior.
  await db
    .insert(editalChunks)
    .values({ editalId: id, idx, data, bytes: data.length })
    .onConflictDoUpdate({
      target: [editalChunks.editalId, editalChunks.idx],
      set: { data, bytes: data.length },
    });
  return { received: idx, uploadedChunks: await chunkCount(db, id), totalChunks: e.totalChunks };
}

async function assemble(db: Db, e: EditalRow): Promise<Uint8Array> {
  if (e.pdfPurgedAt)
    throw new HttpError(
      409,
      'pdf_purged',
      'O PDF deste edital foi apagado pela política de retenção. Os dados aprovados continuam; para ler de novo, reenvie o PDF.',
    );
  const rows = await db
    .select({ idx: editalChunks.idx, data: editalChunks.data })
    .from(editalChunks)
    .where(eq(editalChunks.editalId, e.id))
    .orderBy(asc(editalChunks.idx));
  if (rows.length !== e.totalChunks || rows.some((r, i) => r.idx !== i)) {
    throw new HttpError(409, 'incomplete_upload', 'O envio do arquivo está incompleto. Reenvie o PDF.');
  }
  return new Uint8Array(Buffer.concat(rows.map((r) => Buffer.from(r.data))));
}

export async function finalizeUpload(db: Db, userId: string, id: string): Promise<EditalSummaryDto> {
  const e = await ownedEdital(db, userId, id);
  if (e.status === 'ready') return toSummary(db, e); // idempotente
  if (e.status !== 'uploading')
    throw new HttpError(409, 'invalid_state', 'Este edital não está recebendo arquivo.');
  const bytes = await assemble(db, e);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (bytes.byteLength !== e.sizeBytes || hash !== e.sha256) {
    throw new HttpError(
      422,
      'checksum_mismatch',
      'O arquivo chegou corrompido (verificação de integridade falhou). Envie novamente.',
    );
  }
  if (!isPdf(bytes)) {
    await db
      .update(editais)
      .set({ status: 'failed', error: 'O arquivo não é um PDF válido.', updatedAt: nowIso() })
      .where(eq(editais.id, id));
    throw new HttpError(422, 'not_pdf', 'O arquivo não é um PDF válido.');
  }
  await db
    .update(editais)
    .set({ status: 'ready', error: null, updatedAt: nowIso() })
    .where(eq(editais.id, id));
  return toSummary(db, await ownedEdital(db, userId, id));
}

// ---------- Etapa 1b: importação por link ----------
export async function createFromLink(
  db: Db,
  userId: string,
  input: { positionId: string; url: string; isCurrent: boolean; positionHint?: string | null },
  fetchImpl: typeof fetch = fetch,
): Promise<EditalSummaryDto> {
  await findOwnedPosition(db, userId, input.positionId);
  const { bytes, fileName, finalUrl } = await fetchPdf(input.url, EDITAL_MAX_BYTES, fetchImpl);
  const id = newId();
  const total = Math.ceil(bytes.byteLength / EDITAL_CHUNK_BYTES);
  await db.transaction(async (tx) => {
    await tx.insert(editais).values({
      id,
      ownerId: userId,
      positionId: input.positionId,
      source: 'link',
      sourceUrl: finalUrl.slice(0, 2000),
      fileName,
      sizeBytes: bytes.byteLength,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      totalChunks: total,
      status: 'ready',
      isCurrent: input.isCurrent,
      positionHint: await defaultHint(db, input.positionId, input.positionHint),
      updatedAt: nowIso(),
    });
    for (let i = 0; i < total; i++) {
      const part = Buffer.from(bytes.subarray(i * EDITAL_CHUNK_BYTES, (i + 1) * EDITAL_CHUNK_BYTES));
      await tx.insert(editalChunks).values({ editalId: id, idx: i, data: part, bytes: part.length });
    }
  });
  await audit(db, {
    actorId: userId,
    action: 'edital.link_imported',
    resourceType: 'edital',
    resourceId: id,
  });
  return toSummary(db, await ownedEdital(db, userId, id));
}

// ---------- Etapa 2: leitura pela IA (Escriba) ----------
const FALLBACK_CODES = new Set(['upstream', 'network', 'rate_limited', 'quota', 'not_found']);

export async function extractEdital(
  db: Db,
  userId: string,
  id: string,
  fetchImpl: typeof fetch = fetch,
): Promise<EditalDetailDto> {
  const e = await ownedEdital(db, userId, id);
  if (e.pdfPurgedAt)
    throw new HttpError(
      409,
      'pdf_purged',
      'O PDF deste edital foi apagado pela política de retenção. Reenvie o PDF para uma nova leitura.',
    );
  // Chave do próprio usuário + limites (antes da reserva, para não deixar o edital preso em "lendo").
  const key = await resolveGeminiKey(db, userId);
  const staleBefore = new Date(Date.now() - STALE_EXTRACTION_MS).toISOString();
  // Reserva atômica da etapa: impede duas leituras simultâneas do mesmo edital.
  const claimed = await db
    .update(editais)
    .set({
      status: 'extracting',
      attempts: e.attempts + 1,
      extractStartedAt: nowIso(),
      error: null,
      updatedAt: nowIso(),
    })
    .where(
      and(
        eq(editais.id, id),
        or(
          inArray(editais.status, ['ready', 'failed', 'review']),
          and(eq(editais.status, 'extracting'), lt(editais.extractStartedAt, staleBefore)),
        ),
      ),
    )
    .returning({ id: editais.id });
  if (claimed.length === 0) {
    if (e.status === 'extracting')
      throw new HttpError(409, 'already_processing', 'A leitura deste edital já está em andamento.');
    throw new HttpError(409, 'invalid_state', 'Este edital não pode ser lido agora.');
  }

  const fail = async (message: string) => {
    await db
      .update(editais)
      .set({ status: 'failed', error: message.slice(0, 600), updatedAt: nowIso() })
      .where(eq(editais.id, id));
  };
  const chain = await getModelChain(db, 'content');
  if (!chain.length) {
    await fail('Nenhum modelo Gemini ativo. Peça ao administrador para escolher em Configurações.');
    throw new HttpError(409, 'gemini_model_missing', 'Nenhum modelo Gemini ativo.');
  }
  let fileName: string | null = null;
  try {
    const bytes = await assemble(db, e);
    const file = await uploadFile(key, bytes, 'application/pdf', e.fileName, fetchImpl);
    fileName = file.name;
    let result: GenerateResult | null = null;
    let lastError: unknown = null;
    for (const model of chain) {
      const t0 = Date.now();
      try {
        result = await generate(
          key,
          model,
          {
            turns: [
              {
                role: 'user',
                text: buildEscribaPrompt(e.positionHint),
                files: [{ uri: file.uri, mimeType: file.mimeType }],
              },
            ],
            maxOutputTokens: EXTRACT_MAX_OUTPUT_TOKENS,
            temperature: 0,
            json: true,
            timeoutMs: 230_000,
            retries: 1,
          },
          fetchImpl,
        );
        await recordUsage(db, {
          userId,
          provider: 'gemini',
          operation: 'generateContent.escriba',
          model,
          inputTokens: result.usage.promptTokens,
          outputTokens: result.usage.outputTokens,
          thoughtsTokens: result.usage.thoughtsTokens,
          status: 'ok',
          latencyMs: Date.now() - t0,
        });
        break;
      } catch (err) {
        lastError = err;
        await recordUsage(db, {
          userId,
          provider: 'gemini',
          operation: 'generateContent.escriba',
          model,
          status: 'error',
          errorCode: err instanceof GeminiError ? err.code : 'internal',
          latencyMs: Date.now() - t0,
        });
        if (!(err instanceof GeminiError && FALLBACK_CODES.has(err.code))) break;
      }
    }
    if (!result) throw lastError ?? new Error('Falha na leitura.');
    let extraction: EditalExtraction;
    try {
      extraction = parseExtraction(result.text);
    } catch (perr) {
      const cut = result.finishReason === 'MAX_TOKENS';
      throw new Error(
        cut
          ? 'O edital é grande demais para uma leitura completa. Informe o cargo de interesse e tente de novo (a leitura detalha só esse cargo).'
          : (perr as Error).message,
        { cause: perr },
      );
    }
    if (extraction.positions.length === 0)
      extraction.warnings.unshift('Nenhum cargo foi identificado no documento.');
    await db
      .update(editais)
      .set({
        status: 'review',
        extractionJson: JSON.stringify(extraction),
        model: result.model,
        promptVersion: ESCRIBA_PROMPT_VERSION,
        reviewedAt: null,
        error: null,
        updatedAt: nowIso(),
      })
      .where(eq(editais.id, id));
    await audit(db, { actorId: userId, action: 'edital.extracted', resourceType: 'edital', resourceId: id });
  } catch (err) {
    const message =
      err instanceof GeminiError || err instanceof HttpError || err instanceof Error
        ? err.message
        : 'Falha inesperada na leitura.';
    await fail(message);
  } finally {
    if (fileName) await deleteFile(key, fileName, fetchImpl);
  }
  return getEdital(db, userId, id);
}

// ---------- Etapa 3: conferência humana ----------
export async function saveReview(
  db: Db,
  userId: string,
  id: string,
  data: unknown,
): Promise<EditalDetailDto> {
  const e = await ownedEdital(db, userId, id);
  if (e.status !== 'review')
    throw new HttpError(409, 'invalid_state', 'Só é possível editar durante a conferência.');
  const parsed = extractionSchema.safeParse(data);
  if (!parsed.success) throw new HttpError(422, 'invalid_extraction', 'Dados do edital inválidos.');
  await db
    .update(editais)
    .set({ extractionJson: JSON.stringify(parsed.data), reviewedAt: nowIso(), updatedAt: nowIso() })
    .where(eq(editais.id, id));
  await audit(db, { actorId: userId, action: 'edital.reviewed', resourceType: 'edital', resourceId: id });
  return getEdital(db, userId, id);
}

export async function setEditalKind(
  db: Db,
  userId: string,
  id: string,
  isCurrent: boolean,
): Promise<EditalDetailDto> {
  const e = await ownedEdital(db, userId, id);
  if (e.status === 'approved') throw new HttpError(409, 'invalid_state', 'Edital já aprovado.');
  await db.update(editais).set({ isCurrent, updatedAt: nowIso() }).where(eq(editais.id, id));
  return getEdital(db, userId, id);
}

// ---------- Etapa 4: aprovação ----------
export async function approveEdital(
  db: Db,
  userId: string,
  id: string,
  input: { positionIndex: number; applyToContest: boolean },
): Promise<EditalDetailDto> {
  const e = await ownedEdital(db, userId, id);
  if (e.status !== 'review')
    throw new HttpError(409, 'invalid_state', 'Conclua a leitura e a conferência antes de aprovar.');
  const ext = extractionSchema.parse(JSON.parse(e.extractionJson ?? '{}'));
  const pos = ext.positions[input.positionIndex];
  if (!pos) throw new HttpError(422, 'invalid_position', 'Escolha um cargo do edital.');
  if (pos.subjects.length === 0) {
    throw new HttpError(
      422,
      'no_syllabus',
      'Este cargo não tem conteúdo programático extraído. Escolha outro cargo ou leia de novo informando o cargo de interesse.',
    );
  }
  const owned = await findOwnedPosition(db, userId, e.positionId);
  const now = nowIso();
  await db.transaction(async (tx) => {
    // Disciplinas com o mesmo nome são preservadas (mantêm cursos, aulas e histórico do candidato);
    // as que saíram do programa são removidas; tópicos são substituídos pelos do novo edital.
    const old = await tx
      .select({ id: syllabusSubjects.id, name: syllabusSubjects.name })
      .from(syllabusSubjects)
      .where(eq(syllabusSubjects.positionId, e.positionId));
    const norm = (n: string) =>
      n
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const byName = new Map(old.map((o) => [norm(o.name), o.id]));
    const kept = new Set<string>();
    if (old.length) {
      await tx.delete(syllabusTopics).where(
        inArray(
          syllabusTopics.subjectId,
          old.map((o) => o.id),
        ),
      );
    }
    for (const [si, s] of pos.subjects.entries()) {
      const existing = byName.get(norm(s.name));
      const sid = existing && !kept.has(existing) ? existing : newId();
      const values = {
        editalId: e.id,
        name: s.name,
        weight: s.weight,
        questions: s.questions,
        page: s.page,
        sortOrder: si,
      };
      if (sid === existing) {
        kept.add(sid);
        await tx.update(syllabusSubjects).set(values).where(eq(syllabusSubjects.id, sid));
      } else {
        await tx.insert(syllabusSubjects).values({ id: sid, positionId: e.positionId, ...values });
      }
      if (s.topics.length) {
        await tx.insert(syllabusTopics).values(
          s.topics.map((t, ti) => ({
            id: newId(),
            subjectId: sid,
            label: t.label,
            page: t.page,
            sortOrder: ti,
          })),
        );
      }
    }
    const removed = old.filter((o) => !kept.has(o.id)).map((o) => o.id);
    if (removed.length) {
      await purgeSubjects(tx, removed);
      await tx.delete(syllabusSubjects).where(inArray(syllabusSubjects.id, removed));
    }
    if (input.applyToContest) {
      if (ext.board.value)
        await tx
          .update(contests)
          .set({ boardName: ext.board.value, updatedAt: now })
          .where(eq(contests.id, owned.contestId));
      const examDate = pos.examDate.value ?? ext.examDate.value;
      await tx
        .update(positions)
        .set({
          ...(pos.level ? { level: pos.level } : {}),
          // Edital anterior serve de referência: a data da prova antiga não vira a data do seu concurso.
          ...(e.isCurrent && examDate ? { examDate } : {}),
        })
        .where(eq(positions.id, e.positionId));
    }
    await tx
      .update(editais)
      .set({
        status: 'approved',
        approvedAt: now,
        approvedPositionIndex: input.positionIndex,
        updatedAt: now,
      })
      .where(eq(editais.id, id));
    // O arquivo não é mais necessário (o programa aprovado já está salvo); preserva-se o hash e os metadados.
    await tx.delete(editalChunks).where(eq(editalChunks.editalId, id));
  });
  await audit(db, { actorId: userId, action: 'edital.approved', resourceType: 'edital', resourceId: id });
  return getEdital(db, userId, id);
}

export async function cancelEdital(db: Db, userId: string, id: string): Promise<EditalSummaryDto> {
  const e = await ownedEdital(db, userId, id);
  if (e.status === 'approved') throw new HttpError(409, 'invalid_state', 'Edital já aprovado.');
  await db.transaction(async (tx) => {
    await tx.update(editais).set({ status: 'canceled', updatedAt: nowIso() }).where(eq(editais.id, id));
    await tx.delete(editalChunks).where(eq(editalChunks.editalId, id));
  });
  return toSummary(db, await ownedEdital(db, userId, id));
}

export async function deleteEdital(db: Db, userId: string, id: string): Promise<{ deleted: true }> {
  await ownedEdital(db, userId, id);
  await db.transaction(async (tx) => {
    await tx.delete(editalChunks).where(eq(editalChunks.editalId, id));
    await tx.update(syllabusSubjects).set({ editalId: null }).where(eq(syllabusSubjects.editalId, id));
    await tx.delete(editais).where(eq(editais.id, id));
  });
  await audit(db, { actorId: userId, action: 'edital.deleted', resourceType: 'edital', resourceId: id });
  return { deleted: true };
}

// ---------- Conteúdo programático aprovado ----------
export async function getSyllabus(db: Db, userId: string, positionId?: string): Promise<SyllabusDto | null> {
  let pid = positionId;
  if (!pid) {
    const p = await db
      .select({ a: profiles.activePositionId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    pid = p[0]?.a ?? undefined;
  }
  if (!pid) return null;
  await findOwnedPosition(db, userId, pid);
  const subjects = await db
    .select()
    .from(syllabusSubjects)
    .where(eq(syllabusSubjects.positionId, pid))
    .orderBy(asc(syllabusSubjects.sortOrder));
  const topics = subjects.length
    ? await db
        .select()
        .from(syllabusTopics)
        .where(
          inArray(
            syllabusTopics.subjectId,
            subjects.map((s) => s.id),
          ),
        )
        .orderBy(asc(syllabusTopics.sortOrder))
    : [];
  const editalId = subjects[0]?.editalId ?? null;
  const edital = editalId
    ? (
        await db
          .select({ isCurrent: editais.isCurrent })
          .from(editais)
          .where(eq(editais.id, editalId))
          .limit(1)
      )[0]
    : undefined;
  return {
    positionId: pid,
    editalId,
    isCurrent: edital?.isCurrent ?? null,
    subjects: subjects.map((s) => ({
      id: s.id,
      name: s.name,
      weight: s.weight,
      questions: s.questions,
      page: s.page,
      topics: topics
        .filter((t) => t.subjectId === s.id)
        .map((t) => ({ id: t.id, label: t.label, page: t.page })),
    })),
  };
}
