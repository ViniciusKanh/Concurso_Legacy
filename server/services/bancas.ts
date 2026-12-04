/**
 * Inteligência de Bancas (10_INTELIGENCIA_DE_BANCAS.md).
 * - Relatório pesquisado pelo Explorador com a busca do Google (grounding): fontes e consultas registradas.
 * - Provas anteriores só entram com URL cujo domínio aparece nas fontes efetivamente consultadas.
 * - A distribuição por disciplina vem do edital aprovado (determinística), não de estimativas da IA.
 */
import { and, asc, desc, eq, inArray, isNotNull, lt } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  attemptAnswers,
  attempts,
  boardReports,
  contests,
  editais,
  positions,
  profiles,
  questions,
  syllabusSubjects,
} from '../db/schema.js';
import { HttpError } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { buildExploradorPrompt, EXPLORADOR_PROMPT_VERSION, parseBoardReport } from '../ai/academia.js';
import { aiErrorMessage, runGemini } from '../ai/run.js';
import { audit } from './audit.js';
import { boardReportSchema, type BoardReport } from '../../shared/schemas/academia.js';
import { extractionSchema } from '../../shared/schemas/edital.js';
import type { BoardDto } from '../../shared/api.js';

const STALE_MS = 6 * 60 * 1000;

async function primary(db: Db, userId: string) {
  const p = (
    await db.select({ id: profiles.activePositionId }).from(profiles).where(eq(profiles.userId, userId))
  )[0];
  if (!p?.id) return null;
  return (
    (
      await db
        .select({
          id: positions.id,
          name: positions.name,
          agency: contests.agency,
          board: contests.boardName,
        })
        .from(positions)
        .innerJoin(contests, eq(contests.id, positions.contestId))
        .where(and(eq(positions.id, p.id), eq(contests.ownerId, userId)))
    )[0] ?? null
  );
}

/** Domínio registrável aproximado (ex.: www.cebraspe.org.br → cebraspe.org.br). */
export function baseDomain(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, '');
  const parts = h.split('.');
  const br =
    parts.length >= 3 &&
    ['com', 'org', 'gov', 'edu', 'jus', 'mp', 'leg', 'net'].includes(parts[parts.length - 2]!);
  return parts.slice(br ? -3 : -2).join('.');
}

/** Mantém apenas provas com URL https cujo domínio foi efetivamente consultado na busca. */
export function verifyExams(
  report: BoardReport,
  sources: Array<{ title: string }>,
): { report: BoardReport; dropped: number } {
  const domains = new Set(
    sources
      .map((s) => s.title.toLowerCase().trim())
      .filter((t) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(t))
      .map(baseDomain),
  );
  const kept = report.pastExams.filter((e) => {
    try {
      const u = new URL(e.url);
      return u.protocol === 'https:' && domains.has(baseDomain(u.hostname));
    } catch {
      return false;
    }
  });
  return { report: { ...report, pastExams: kept }, dropped: report.pastExams.length - kept.length };
}

export async function getBoard(db: Db, userId: string): Promise<BoardDto> {
  const pos = await primary(db, userId);
  if (!pos)
    return { contest: null, report: null, incidence: [], editalTotal: null, rules: [], performance: [] };
  const subs = await db
    .select()
    .from(syllabusSubjects)
    .where(eq(syllabusSubjects.positionId, pos.id))
    .orderBy(asc(syllabusSubjects.sortOrder));
  const total = subs.reduce((a, s) => a + (s.questions ?? 0), 0);
  const rep = (
    await db
      .select()
      .from(boardReports)
      .where(and(eq(boardReports.ownerId, userId), eq(boardReports.positionId, pos.id)))
      .orderBy(desc(boardReports.startedAt))
      .limit(1)
  )[0];
  let rules: BoardDto['rules'] = [];
  const editalId = subs[0]?.editalId;
  if (editalId) {
    const e = (
      await db.select({ j: editais.extractionJson }).from(editais).where(eq(editais.id, editalId))
    )[0];
    const ext = e?.j ? extractionSchema.safeParse(JSON.parse(e.j)) : null;
    if (ext?.success)
      rules = ext.data.rules.map((r) => ({ label: r.label ?? '', value: r.value ?? '', page: r.page }));
  }
  const ans = subs.length
    ? await db
        .select({ s: questions.subjectId, correct: attemptAnswers.correct })
        .from(attemptAnswers)
        .innerJoin(attempts, eq(attempts.id, attemptAnswers.attemptId))
        .innerJoin(questions, eq(questions.id, attemptAnswers.questionId))
        .where(
          and(
            eq(attempts.userId, userId),
            isNotNull(attempts.submittedAt),
            isNotNull(attemptAnswers.chosenIndex),
            inArray(
              questions.subjectId,
              subs.map((s) => s.id),
            ),
          ),
        )
    : [];
  const stale = rep?.status === 'generating' && Date.now() - Date.parse(rep.startedAt) > STALE_MS;
  const parsed = rep?.reportJson ? boardReportSchema.safeParse(JSON.parse(rep.reportJson)) : null;
  const stored = rep?.reportJson ? (JSON.parse(rep.reportJson) as { droppedExams?: number }) : null;
  return {
    contest: { agency: pos.agency, positionName: pos.name, boardName: pos.board, positionId: pos.id },
    report: rep
      ? {
          status: stale ? 'failed' : rep.status,
          error: stale ? 'A pesquisa foi interrompida. Tente novamente.' : rep.error,
          report: parsed?.success ? parsed.data : null,
          sources: JSON.parse(rep.sourcesJson) as Array<{ uri: string; title: string }>,
          queries: JSON.parse(rep.queriesJson) as string[],
          model: rep.model,
          updatedAt: rep.updatedAt,
          droppedExams: stored?.droppedExams ?? 0,
        }
      : null,
    incidence: subs.map((s) => ({
      subjectId: s.id,
      name: s.name,
      questions: s.questions,
      weight: s.weight,
      share: total > 0 && s.questions !== null ? s.questions / total : null,
    })),
    editalTotal: total > 0 ? total : null,
    rules,
    performance: subs.map((s) => {
      const sa = ans.filter((a) => a.s === s.id);
      return {
        subjectId: s.id,
        name: s.name,
        answered: sa.length,
        accuracy: sa.length ? sa.filter((a) => a.correct).length / sa.length : null,
      };
    }),
  };
}

export async function researchBoard(
  db: Db,
  userId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BoardDto> {
  const pos = await primary(db, userId);
  if (!pos) throw new HttpError(409, 'no_contest', 'Defina o concurso principal primeiro.');
  if (!pos.board)
    throw new HttpError(
      409,
      'no_board',
      'A banca do concurso ainda não é conhecida. Aprove o edital ou informe a banca no Atlas dos Concursos.',
    );
  const staleBefore = new Date(Date.now() - STALE_MS).toISOString();
  const running = await db
    .select({ id: boardReports.id })
    .from(boardReports)
    .where(
      and(
        eq(boardReports.ownerId, userId),
        eq(boardReports.positionId, pos.id),
        eq(boardReports.status, 'generating'),
      ),
    );
  const fresh = running.length
    ? await db
        .select({ id: boardReports.id })
        .from(boardReports)
        .where(
          and(
            inArray(
              boardReports.id,
              running.map((r) => r.id),
            ),
            lt(boardReports.startedAt, staleBefore),
          ),
        )
    : [];
  if (running.length > fresh.length)
    throw new HttpError(409, 'already_processing', 'A pesquisa da banca já está em andamento.');
  const id = newId();
  const now = nowIso();
  await db.insert(boardReports).values({
    id,
    ownerId: userId,
    positionId: pos.id,
    board: pos.board,
    status: 'generating',
    startedAt: now,
    updatedAt: now,
  });
  try {
    const r = await runGemini(
      db,
      userId,
      'explorador',
      {
        turns: [
          {
            role: 'user',
            text: buildExploradorPrompt({ board: pos.board, agency: pos.agency, position: pos.name }),
          },
        ],
        maxOutputTokens: 12_288,
        temperature: 0.2,
        googleSearch: true,
      },
      fetchImpl,
    );
    const sources = r.grounding?.sources ?? [];
    if (!sources.length)
      throw new Error(
        'A pesquisa não retornou fontes verificáveis. Verifique se o modelo ativo suporta a busca do Google e tente novamente.',
      );
    const { report, dropped } = verifyExams(parseBoardReport(r.text), sources);
    // Deduplica fontes por domínio/título para exibição.
    const seen = new Set<string>();
    const uniq = sources.filter((s) => (seen.has(s.title) ? false : (seen.add(s.title), true))).slice(0, 30);
    await db
      .update(boardReports)
      .set({
        status: 'ready',
        reportJson: JSON.stringify({ ...report, droppedExams: dropped }),
        sourcesJson: JSON.stringify(uniq),
        queriesJson: JSON.stringify(r.grounding?.queries ?? []),
        model: r.model,
        promptVersion: EXPLORADOR_PROMPT_VERSION,
        error: null,
        updatedAt: nowIso(),
      })
      .where(eq(boardReports.id, id));
    await audit(db, {
      actorId: userId,
      action: 'board.researched',
      resourceType: 'position',
      resourceId: pos.id,
    });
  } catch (err) {
    await db
      .update(boardReports)
      .set({
        status: 'failed',
        error: aiErrorMessage(err, 'Falha na pesquisa da banca.'),
        updatedAt: nowIso(),
      })
      .where(eq(boardReports.id, id));
  }
  return getBoard(db, userId);
}
