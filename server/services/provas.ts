/**
 * Provas anteriores e Mapa de Incidência (10_INTELIGENCIA_DE_BANCAS.md).
 * - Envio em partes (como o edital) ou link público com proteção SSRF; o PDF é apagado após a análise.
 * - O Analista (Gemini) classifica cada questão por disciplina, assunto e dificuldade.
 * - Opcional (D019): importar as questões oficiais para o banco PRIVADO do usuário, com o gabarito oficial.
 * - A incidência é calculada de forma determinística pelo sistema, com denominadores explícitos.
 */
import {
  ANALISTA_IMPORT_PROMPT_VERSION,
  buildAnalistaImportPrompt,
  parseAnswerKey,
  parseImport,
  type ExamImport,
} from '../ai/academia.js';
import { resolveGeminiKey } from './ai-access.js';
import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, lt, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  contests,
  pastExamChunks,
  pastExams,
  pastQuestions,
  positions,
  profiles,
  questions,
  syllabusSubjects,
  syllabusTopics,
} from '../db/schema.js';
import { HttpError, notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { deleteFile, GeminiError, generate, uploadFile, type GenerateResult } from '../ai/gemini.js';
import { ANALISTA_PROMPT_VERSION, buildAnalistaPrompt, parseAnalysis } from '../ai/academia.js';
import { aiErrorMessage } from '../ai/run.js';
import { fetchPdf, isPdf } from '../research/fetch-pdf.js';
import { getModelChain } from './settings.js';
import { recordUsage } from './usage.js';
import { audit } from './audit.js';
import { findOwnedPosition } from './contests.js';
import { EDITAL_CHUNK_BYTES, EDITAL_MAX_BYTES } from '../../shared/schemas/edital.js';
import type { IncidenceDto, PastExamDto } from '../../shared/api.js';

const STALE_MS = 6 * 60 * 1000;
const FALLBACK = new Set(['upstream', 'network', 'rate_limited', 'quota', 'not_found']);
type ExamRow = typeof pastExams.$inferSelect;

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

async function owned(db: Db, userId: string, id: string): Promise<ExamRow> {
  const r = await db
    .select()
    .from(pastExams)
    .where(and(eq(pastExams.id, id), eq(pastExams.ownerId, userId)))
    .limit(1);
  if (!r[0]) throw notFound('Prova não encontrada.');
  return r[0];
}

function toDto(r: ExamRow, uploaded?: number): PastExamDto {
  const stale = r.status === 'analyzing' && r.startedAt && Date.now() - Date.parse(r.startedAt) > STALE_MS;
  return {
    id: r.id,
    source: r.source,
    sourceUrl: r.sourceUrl,
    fileName: r.fileName,
    sizeBytes: r.sizeBytes,
    status: stale ? 'failed' : r.status,
    error: stale ? 'A análise foi interrompida. Tente novamente.' : r.error,
    year: r.year,
    board: r.board,
    agency: r.agency,
    positionName: r.positionName,
    questionCount: r.questionCount,
    importQuestions: r.importQuestions,
    importedCount: r.importedCount,
    importNote: r.importNote,
    model: r.model,
    totalChunks: r.totalChunks,
    uploadedChunks: uploaded ?? r.totalChunks,
    createdAt: r.createdAt,
  };
}

async function activePositionId(db: Db, userId: string): Promise<string | null> {
  return (
    (await db.select({ id: profiles.activePositionId }).from(profiles).where(eq(profiles.userId, userId)))[0]
      ?.id ?? null
  );
}

export async function listExams(db: Db, userId: string): Promise<PastExamDto[]> {
  const rows = await db
    .select()
    .from(pastExams)
    .where(eq(pastExams.ownerId, userId))
    .orderBy(desc(pastExams.createdAt))
    .limit(100);
  return rows.map((r) => toDto(r));
}

export async function createExamUpload(
  db: Db,
  userId: string,
  input: { positionId?: string; fileName: string; sizeBytes: number; sha256: string },
): Promise<PastExamDto> {
  const positionId = input.positionId ?? (await activePositionId(db, userId));
  if (!positionId)
    throw new HttpError(409, 'no_contest', 'Defina o concurso principal antes de importar provas.');
  await findOwnedPosition(db, userId, positionId);
  const id = newId();
  await db.insert(pastExams).values({
    id,
    ownerId: userId,
    positionId,
    source: 'upload',
    fileName: input.fileName.replace(/[^\p{L}\p{N}.\- _()]+/gu, '_').slice(0, 160),
    sizeBytes: input.sizeBytes,
    sha256: input.sha256,
    totalChunks: Math.ceil(input.sizeBytes / EDITAL_CHUNK_BYTES),
    status: 'uploading',
    updatedAt: nowIso(),
  });
  return toDto(await owned(db, userId, id), 0);
}

export async function putExamChunk(db: Db, userId: string, id: string, idx: number, bytes: Uint8Array) {
  const e = await owned(db, userId, id);
  if (e.status !== 'uploading')
    throw new HttpError(409, 'invalid_state', 'Esta prova não está recebendo arquivo.');
  if (!Number.isInteger(idx) || idx < 0 || idx >= e.totalChunks)
    throw new HttpError(422, 'invalid_chunk', 'Parte inválida.');
  const expected = idx === e.totalChunks - 1 ? e.sizeBytes - idx * EDITAL_CHUNK_BYTES : EDITAL_CHUNK_BYTES;
  if (bytes.byteLength !== expected)
    throw new HttpError(422, 'invalid_chunk', 'Tamanho da parte não confere.');
  const data = Buffer.from(bytes);
  await db
    .insert(pastExamChunks)
    .values({ examId: id, idx, data, bytes: data.length })
    .onConflictDoUpdate({
      target: [pastExamChunks.examId, pastExamChunks.idx],
      set: { data, bytes: data.length },
    });
  return { received: idx };
}

async function assemble(db: Db, e: ExamRow): Promise<Uint8Array> {
  const rows = await db
    .select({ idx: pastExamChunks.idx, data: pastExamChunks.data })
    .from(pastExamChunks)
    .where(eq(pastExamChunks.examId, e.id))
    .orderBy(asc(pastExamChunks.idx));
  if (rows.length !== e.totalChunks || rows.some((r, i) => r.idx !== i))
    throw new HttpError(409, 'incomplete_upload', 'O envio do arquivo está incompleto. Reenvie o PDF.');
  return new Uint8Array(Buffer.concat(rows.map((r) => Buffer.from(r.data))));
}

export async function finalizeExam(db: Db, userId: string, id: string): Promise<PastExamDto> {
  const e = await owned(db, userId, id);
  if (e.status === 'ready') return toDto(e);
  if (e.status !== 'uploading')
    throw new HttpError(409, 'invalid_state', 'Esta prova não está recebendo arquivo.');
  const bytes = await assemble(db, e);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (bytes.byteLength !== e.sizeBytes || hash !== e.sha256)
    throw new HttpError(422, 'checksum_mismatch', 'O arquivo chegou corrompido. Envie novamente.');
  if (!isPdf(bytes)) {
    await db
      .update(pastExams)
      .set({ status: 'failed', error: 'O arquivo não é um PDF válido.', updatedAt: nowIso() })
      .where(eq(pastExams.id, id));
    throw new HttpError(422, 'not_pdf', 'O arquivo não é um PDF válido.');
  }
  await db
    .update(pastExams)
    .set({ status: 'ready', error: null, updatedAt: nowIso() })
    .where(eq(pastExams.id, id));
  return toDto(await owned(db, userId, id));
}

export async function createExamFromLink(
  db: Db,
  userId: string,
  input: { url: string; positionId?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<PastExamDto> {
  const positionId = input.positionId ?? (await activePositionId(db, userId));
  if (!positionId)
    throw new HttpError(409, 'no_contest', 'Defina o concurso principal antes de importar provas.');
  await findOwnedPosition(db, userId, positionId);
  const pdf = await fetchPdf(input.url, EDITAL_MAX_BYTES, fetchImpl);
  const id = newId();
  const chunks = Math.ceil(pdf.bytes.byteLength / EDITAL_CHUNK_BYTES);
  await db.transaction(async (tx) => {
    await tx.insert(pastExams).values({
      id,
      ownerId: userId,
      positionId,
      source: 'link',
      sourceUrl: pdf.finalUrl,
      fileName: pdf.fileName.slice(0, 160),
      sizeBytes: pdf.bytes.byteLength,
      sha256: createHash('sha256').update(pdf.bytes).digest('hex'),
      totalChunks: chunks,
      status: 'ready',
      updatedAt: nowIso(),
    });
    for (let i = 0; i < chunks; i++) {
      const data = Buffer.from(pdf.bytes.subarray(i * EDITAL_CHUNK_BYTES, (i + 1) * EDITAL_CHUNK_BYTES));
      await tx.insert(pastExamChunks).values({ examId: id, idx: i, data, bytes: data.length });
    }
  });
  return toDto(await owned(db, userId, id));
}

/** Analista: classifica as questões da prova. Etapa idempotente e retomável. */
export async function analyzeExam(
  db: Db,
  userId: string,
  id: string,
  fetchImpl: typeof fetch = fetch,
  opts: { importQuestions?: boolean; answerKey?: string | null } = {},
): Promise<PastExamDto> {
  let e = await owned(db, userId, id);
  const key = await resolveGeminiKey(db, userId); // antes da reserva
  if (opts.importQuestions !== undefined && e.status !== 'analyzing') {
    await db
      .update(pastExams)
      .set({
        importQuestions: opts.importQuestions,
        answerKey: opts.answerKey?.trim() || null,
        updatedAt: nowIso(),
      })
      .where(eq(pastExams.id, id));
    e = await owned(db, userId, id);
  }
  if (e.status === 'analyzed' && e.importQuestions && e.importedCount === null)
    throw new HttpError(
      409,
      'reupload_needed',
      'O PDF desta prova já foi apagado após a análise. Envie a prova de novo marcando "Importar questões".',
    );
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const claimed = await db
    .update(pastExams)
    .set({ status: 'analyzing', startedAt: nowIso(), error: null, updatedAt: nowIso() })
    .where(
      and(
        eq(pastExams.id, id),
        or(
          inArray(pastExams.status, ['ready', 'failed']),
          and(eq(pastExams.status, 'analyzing'), lt(pastExams.startedAt, staleBefore)),
        ),
      ),
    )
    .returning({ id: pastExams.id });
  if (!claimed.length) {
    if (e.status === 'analyzed') return toDto(e);
    throw new HttpError(409, 'already_processing', 'Esta prova já está sendo analisada.');
  }
  const subjects = await db
    .select()
    .from(syllabusSubjects)
    .where(eq(syllabusSubjects.positionId, e.positionId))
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
    : [];
  const chain = await getModelChain(db, 'content');
  let fileName: string | null = null;
  try {
    if (!subjects.length)
      throw new Error(
        'Aprove o edital antes: a análise classifica as questões pelas disciplinas do seu programa.',
      );
    if (!chain.length)
      throw new Error('Nenhum modelo Gemini ativo. Peça ao administrador para escolher em Configurações.');
    const bytes = await assemble(db, e);
    const file = await uploadFile(key, bytes, 'application/pdf', e.fileName, fetchImpl);
    fileName = file.name;
    let result: GenerateResult | null = null;
    let lastErr: unknown = null;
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
                text: (e.importQuestions ? buildAnalistaImportPrompt : buildAnalistaPrompt)(
                  subjects.map((s) => ({
                    name: s.name,
                    topics: topics.filter((t) => t.subjectId === s.id).map((t) => t.label),
                  })),
                ),
                files: [{ uri: file.uri, mimeType: file.mimeType }],
              },
            ],
            maxOutputTokens: e.importQuestions ? 65_536 : 24_576,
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
          operation: 'generateContent.analista',
          model,
          inputTokens: result.usage.promptTokens,
          outputTokens: result.usage.outputTokens,
          thoughtsTokens: result.usage.thoughtsTokens,
          status: 'ok',
          latencyMs: Date.now() - t0,
        });
        break;
      } catch (err) {
        lastErr = err;
        await recordUsage(db, {
          userId,
          provider: 'gemini',
          operation: 'generateContent.analista',
          model,
          status: 'error',
          errorCode: err instanceof GeminiError ? err.code : 'internal',
          latencyMs: Date.now() - t0,
        });
        if (!(err instanceof GeminiError && FALLBACK.has(err.code))) break;
      }
    }
    if (!result) throw lastErr ?? new Error('Falha na análise.');
    const imported = e.importQuestions ? parseImport(result.text) : null;
    const a = imported ?? parseAnalysis(result.text);
    if (!a.questions.length)
      throw new Error(
        a.warning || 'Nenhuma questão foi identificada no documento. Confira se o PDF é o caderno de prova.',
      );
    const byName = new Map(subjects.map((s) => [norm(s.name), s]));
    await db.transaction(async (tx) => {
      await tx.delete(pastQuestions).where(eq(pastQuestions.examId, id));
      await tx.insert(pastQuestions).values(
        a.questions.map((q) => {
          const s = byName.get(norm(q.subject));
          return {
            id: newId(),
            examId: id,
            number: q.n,
            subjectId: s?.id ?? null,
            subjectName: s?.name ?? 'Outra',
            topic: q.topic,
            difficulty: q.difficulty,
            annulled: q.annulled,
          };
        }),
      );
      await tx
        .update(pastExams)
        .set({
          status: 'analyzed',
          year: a.year,
          board: a.board,
          agency: a.agency,
          positionName: a.position,
          questionCount: a.questions.filter((q) => !q.annulled).length,
          model: result.model,
          promptVersion: imported ? ANALISTA_IMPORT_PROMPT_VERSION : ANALISTA_PROMPT_VERSION,
          error: null,
          updatedAt: nowIso(),
        })
        .where(eq(pastExams.id, id));
      // O arquivo não é mais necessário: só a classificação é guardada (direitos autorais).
      await tx.delete(pastExamChunks).where(eq(pastExamChunks.examId, id));
      if (imported) {
        // Questões oficiais vão para o banco PRIVADO do usuário (estudo pessoal), com o gabarito oficial.
        await tx.delete(questions).where(and(eq(questions.ownerId, userId), eq(questions.pastExamId, id)));
        const plan = planImport(imported, subjects, e.answerKey);
        if (plan.rows.length)
          await tx.insert(questions).values(
            plan.rows.map((r) => ({
              id: newId(),
              ownerId: userId,
              ...r,
              pastExamId: id,
              model: result!.model,
              promptVersion: ANALISTA_IMPORT_PROMPT_VERSION,
            })),
          );
        await tx
          .update(pastExams)
          .set({ importedCount: plan.rows.length, importNote: plan.note })
          .where(eq(pastExams.id, id));
      }
    });
    await audit(db, { actorId: userId, action: 'exam.analyzed', resourceType: 'past_exam', resourceId: id });
  } catch (err) {
    await db
      .update(pastExams)
      .set({ status: 'failed', error: aiErrorMessage(err, 'Falha na análise.'), updatedAt: nowIso() })
      .where(eq(pastExams.id, id));
  } finally {
    if (fileName) await deleteFile(key, fileName, fetchImpl);
  }
  return toDto(await owned(db, userId, id));
}

export async function deleteExam(db: Db, userId: string, id: string): Promise<{ deleted: true }> {
  await owned(db, userId, id);
  await db.transaction(async (tx) => {
    await tx.delete(pastQuestions).where(eq(pastQuestions.examId, id));
    await tx.delete(pastExamChunks).where(eq(pastExamChunks.examId, id));
    await tx.delete(pastExams).where(eq(pastExams.id, id));
  });
  return { deleted: true };
}

// ---------------- Mapa de Incidência (cálculo determinístico) ----------------
export function trendOf(byYear: Map<number, { hit: number; total: number }>): 'up' | 'down' | 'flat' | null {
  const years = [...byYear.keys()].sort((a, b) => a - b);
  if (years.length < 2) return null;
  const mid = Math.floor(years.length / 2);
  const share = (ys: number[]) => {
    const h = ys.reduce((a, y) => a + byYear.get(y)!.hit, 0);
    const t = ys.reduce((a, y) => a + byYear.get(y)!.total, 0);
    return t ? h / t : 0;
  };
  const d = share(years.slice(mid)) - share(years.slice(0, mid));
  return d >= 0.01 ? 'up' : d <= -0.01 ? 'down' : 'flat';
}

export async function getIncidence(
  db: Db,
  userId: string,
  opts: { subjectId?: string | null; lastYears?: number | null },
): Promise<IncidenceDto> {
  const pid = await activePositionId(db, userId);
  const pos = pid
    ? (
        await db
          .select({
            id: positions.id,
            name: positions.name,
            agency: contests.agency,
            board: contests.boardName,
          })
          .from(positions)
          .innerJoin(contests, eq(contests.id, positions.contestId))
          .where(and(eq(positions.id, pid), eq(contests.ownerId, userId)))
      )[0]
    : undefined;
  const empty: IncidenceDto = {
    contest: null,
    source: 'none',
    years: [],
    exams: [],
    summary: { exams: 0, questions: 0, subjects: 0, topics: 0 },
    bySubject: [],
    selected: null,
    byTopic: [],
    evolution: [],
    difficulty: { facil: 0, media: 0, dificil: 0 },
    insights: [],
  };
  if (!pos) return empty;
  const subjects = await db
    .select()
    .from(syllabusSubjects)
    .where(eq(syllabusSubjects.positionId, pos.id))
    .orderBy(asc(syllabusSubjects.sortOrder));
  const allExams = await db
    .select()
    .from(pastExams)
    .where(and(eq(pastExams.ownerId, userId), eq(pastExams.positionId, pos.id)))
    .orderBy(desc(pastExams.createdAt));
  const analyzed = allExams.filter((x) => x.status === 'analyzed');
  const years = [...new Set(analyzed.map((x) => x.year).filter((y): y is number => !!y))].sort(
    (a, b) => b - a,
  );
  const cutoff = opts.lastYears && years.length ? years[0]! - opts.lastYears + 1 : null;
  const exams = analyzed.filter((x) => cutoff === null || (x.year ?? 0) >= cutoff);
  const qs = exams.length
    ? (
        await db
          .select()
          .from(pastQuestions)
          .where(
            inArray(
              pastQuestions.examId,
              exams.map((x) => x.id),
            ),
          )
      ).filter((q) => !q.annulled)
    : [];
  const base = {
    contest: { agency: pos.agency, positionName: pos.name, boardName: pos.board },
    years,
    exams: allExams.map((r) => toDto(r)),
  };

  if (!qs.length) {
    // Sem provas analisadas: distribuição oficial do edital (claramente identificada).
    const total = subjects.reduce((a, s) => a + (s.questions ?? 0), 0);
    return {
      ...empty,
      ...base,
      source: total ? 'edital' : 'none',
      summary: { exams: 0, questions: total, subjects: subjects.length, topics: 0 },
      bySubject: total
        ? subjects
            .map((s) => ({
              subjectId: s.id,
              name: s.name,
              count: s.questions ?? 0,
              share: (s.questions ?? 0) / total,
            }))
            .sort((a, b) => b.count - a.count)
        : [],
    };
  }

  const yearOf = new Map(exams.map((x) => [x.id, x.year]));
  const total = qs.length;
  const subjMap = new Map<string, { subjectId: string | null; name: string; count: number }>();
  for (const q of qs) {
    const k = q.subjectId ?? 'outra';
    const v = subjMap.get(k) ?? {
      subjectId: q.subjectId,
      name: q.subjectId ? q.subjectName : 'Outras / fora do edital',
      count: 0,
    };
    v.count++;
    subjMap.set(k, v);
  }
  const bySubject = [...subjMap.values()]
    .map((v) => ({ ...v, share: v.count / total }))
    .sort((a, b) => b.count - a.count);
  const selId =
    opts.subjectId && subjMap.has(opts.subjectId)
      ? opts.subjectId
      : (bySubject.find((b) => b.subjectId)?.subjectId ?? null);
  const selQs = qs.filter((q) => q.subjectId === selId);
  const totalsByYear = new Map<number, number>();
  for (const q of qs) {
    const y = yearOf.get(q.examId);
    if (y) totalsByYear.set(y, (totalsByYear.get(y) ?? 0) + 1);
  }
  const topicMap = new Map<
    string,
    { topic: string; count: number; byYear: Map<number, { hit: number; total: number }> }
  >();
  for (const q of selQs) {
    const k = norm(q.topic);
    const v = topicMap.get(k) ?? { topic: q.topic, count: 0, byYear: new Map() };
    v.count++;
    topicMap.set(k, v);
  }
  // tendência do assunto: participação dentro da disciplina, ano a ano
  const selByYear = new Map<number, number>();
  for (const q of selQs) {
    const y = yearOf.get(q.examId);
    if (y) selByYear.set(y, (selByYear.get(y) ?? 0) + 1);
  }
  for (const v of topicMap.values()) {
    for (const [y, t] of selByYear) v.byYear.set(y, { hit: 0, total: t });
    for (const q of selQs) {
      const y = yearOf.get(q.examId);
      if (y && norm(q.topic) === norm(v.topic)) v.byYear.get(y)!.hit++;
    }
  }
  const byTopic = [...topicMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map((v) => ({
      topic: v.topic,
      count: v.count,
      share: selQs.length ? v.count / selQs.length : 0,
      trend: trendOf(v.byYear),
    }));
  const evolution = [...totalsByYear.keys()]
    .sort((a, b) => a - b)
    .map((y) => ({ year: y, share: (selByYear.get(y) ?? 0) / totalsByYear.get(y)! }));
  const difficulty = { facil: 0, media: 0, dificil: 0 };
  for (const q of qs) difficulty[q.difficulty]++;
  const sel = bySubject.find((b) => b.subjectId === selId) ?? null;
  const insights: string[] = [];
  if (bySubject[0])
    insights.push(
      `${bySubject[0].name} concentra ${(bySubject[0].share * 100).toFixed(1).replace('.', ',')}% das questões analisadas.`,
    );
  if (sel && byTopic[0])
    insights.push(
      `"${byTopic[0].topic}" é o assunto mais cobrado em ${sel.name} (${(byTopic[0].share * 100).toFixed(1).replace('.', ',')}% da disciplina).`,
    );
  const rising = byTopic
    .filter((t) => t.trend === 'up')
    .slice(0, 2)
    .map((t) => t.topic);
  if (rising.length) insights.push(`Tendência de alta: ${rising.join(' e ')}.`);
  const outside = subjMap.get('outra');
  if (outside) insights.push(`${outside.count} questão(ões) não se encaixam nas disciplinas do seu edital.`);
  if (exams.length < 3)
    insights.push(`Amostra pequena (${exams.length} prova(s)): use como indício, não como previsão.`);
  return {
    ...base,
    source: 'provas',
    summary: {
      exams: exams.length,
      questions: total,
      subjects: bySubject.filter((b) => b.subjectId).length,
      topics: new Set(qs.map((q) => norm(q.topic))).size,
    },
    bySubject,
    selected: sel && sel.subjectId ? { subjectId: sel.subjectId, name: sel.name } : null,
    byTopic,
    evolution,
    difficulty,
    insights,
  };
}

const LETTERS = 'ABCDE';
/**
 * Decide, de forma determinística, quais questões transcritas entram no banco e com qual gabarito.
 * O gabarito vem do texto oficial informado pelo usuário; sem ele, do gabarito impresso no PDF. Nunca da IA "deduzindo".
 */
export function planImport(
  a: ExamImport,
  subjects: Array<{ id: string; name: string }>,
  answerKey: string | null,
): {
  rows: Array<{
    subjectId: string;
    topic: string;
    stem: string;
    optionsJson: string;
    correctIndex: number;
    explanation: string;
    distractorsJson: string;
    difficulty: 'facil' | 'media' | 'dificil';
    origin: 'oficial';
    sourceLabel: string;
  }>;
  note: string;
} {
  const key = answerKey ? parseAnswerKey(answerKey) : null;
  const byName = new Map(subjects.map((s) => [norm(s.name), s]));
  const skip = { anulada: 0, semGabarito: 0, imagem: 0, foraDoEdital: 0, invalida: 0 };
  const label = [a.board, a.year, a.agency, a.position].filter(Boolean).join(' · ') || 'Prova oficial';
  const rows: ReturnType<typeof planImport>['rows'] = [];
  for (const q of a.questions) {
    const s = byName.get(norm(q.subject));
    if (q.annulled) {
      skip.anulada++;
      continue;
    }
    if (!s) {
      skip.foraDoEdital++;
      continue;
    }
    if (q.needsImage) {
      skip.imagem++;
      continue;
    }
    const opts = q.options.filter((o) => o.length > 0);
    if (opts.length < 2 || q.stem.length < 10 || q.n === null) {
      skip.invalida++;
      continue;
    }
    const letter = (key ? key.get(q.n) : q.answerFromDocument?.toUpperCase()) ?? null;
    if (letter === 'X') {
      skip.anulada++;
      continue;
    }
    const isCE = opts.length === 2 && /^certo$/i.test(opts[0]!) && /^errado$/i.test(opts[1]!);
    const idx = !letter
      ? -1
      : isCE
        ? letter === 'C'
          ? 0
          : letter === 'E'
            ? 1
            : -1
        : LETTERS.indexOf(letter);
    if (idx < 0 || idx >= opts.length) {
      skip.semGabarito++;
      continue;
    }
    rows.push({
      subjectId: s.id,
      topic: q.topic,
      stem: q.stem,
      optionsJson: JSON.stringify(opts),
      correctIndex: idx,
      explanation: `Gabarito oficial: ${isCE ? (idx === 0 ? 'Certo' : 'Errado') : LETTERS[idx]}. Questão oficial transcrita da prova (${label}, questão ${q.n}). Peça ao Oráculo um comentário depois de responder.`,
      distractorsJson: '[]',
      difficulty: q.difficulty,
      origin: 'oficial',
      sourceLabel: `${label} — questão ${q.n}`,
    });
  }
  const parts = [
    skip.anulada && `${skip.anulada} anulada(s)`,
    skip.semGabarito && `${skip.semGabarito} sem gabarito oficial`,
    skip.imagem && `${skip.imagem} dependente(s) de imagem`,
    skip.foraDoEdital && `${skip.foraDoEdital} fora do seu edital`,
    skip.invalida && `${skip.invalida} ilegível(is)`,
  ].filter(Boolean);
  return {
    rows,
    note: `${rows.length} questão(ões) importada(s)${parts.length ? `; ignoradas: ${parts.join(', ')}` : ''}.`,
  };
}
