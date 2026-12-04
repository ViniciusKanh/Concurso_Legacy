import { and, desc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { contests, positions, profiles } from '../db/schema.js';
import { notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { audit } from './audit.js';
import type { ContestSummary } from '../../shared/api.js';
import type { contestCreateSchema } from '../../shared/schemas/contest.js';
import type { z } from 'zod';

type CreateInput = z.output<typeof contestCreateSchema>;

/** Lista somente concursos do próprio usuário (isolamento por owner_id derivado da sessão). */
export async function listContests(db: Db, userId: string): Promise<ContestSummary[]> {
  const profile = await db
    .select({ active: profiles.activePositionId })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  const activeId = profile[0]?.active ?? null;
  const rows = await db
    .select({ c: contests, p: positions })
    .from(contests)
    .innerJoin(positions, eq(positions.contestId, contests.id))
    .where(eq(contests.ownerId, userId))
    .orderBy(desc(contests.createdAt));
  return rows.map(({ c, p }) => ({
    contestId: c.id,
    positionId: p.id,
    agency: c.agency,
    title: c.title,
    positionName: p.name,
    level: p.level,
    boardName: c.boardName,
    examDate: p.examDate,
    status: c.status,
    isPrimary: p.id === activeId,
    createdAt: c.createdAt,
  }));
}

export async function createContest(db: Db, userId: string, input: CreateInput): Promise<ContestSummary> {
  const contestId = newId();
  const positionId = newId();
  const now = nowIso();
  await db.transaction(async (tx) => {
    await tx.insert(contests).values({
      id: contestId,
      ownerId: userId,
      agency: input.agency,
      title: input.title || null,
      boardName: input.boardName || null,
      updatedAt: now,
    });
    await tx.insert(positions).values({
      id: positionId,
      contestId,
      name: input.positionName,
      level: input.level ?? null,
      examDate: input.examDate ?? null,
    });
    const prof = await tx
      .select({ active: profiles.activePositionId })
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);
    if (input.makePrimary || !prof[0]?.active) {
      await tx
        .update(profiles)
        .set({ activePositionId: positionId, updatedAt: now })
        .where(eq(profiles.userId, userId));
    }
  });
  await audit(db, {
    actorId: userId,
    action: 'contest.created',
    resourceType: 'contest',
    resourceId: contestId,
  });
  const created = (await listContests(db, userId)).find((c) => c.positionId === positionId);
  if (!created) throw notFound();
  return created;
}

/** Verifica posse via recurso pai (contest.owner_id) — proteção contra IDOR. */
export async function findOwnedPosition(db: Db, userId: string, positionId: string) {
  const rows = await db
    .select({ positionId: positions.id, contestId: contests.id, status: contests.status })
    .from(positions)
    .innerJoin(contests, eq(contests.id, positions.contestId))
    .where(and(eq(positions.id, positionId), eq(contests.ownerId, userId)))
    .limit(1);
  if (!rows[0]) throw notFound('Concurso não encontrado.');
  return rows[0];
}

export async function setPrimaryPosition(
  db: Db,
  userId: string,
  positionId: string,
): Promise<ContestSummary[]> {
  const owned = await findOwnedPosition(db, userId, positionId);
  await db.transaction(async (tx) => {
    if (owned.status === 'archived') {
      await tx
        .update(contests)
        .set({ status: 'active', updatedAt: nowIso() })
        .where(eq(contests.id, owned.contestId));
    }
    await tx
      .update(profiles)
      .set({ activePositionId: positionId, updatedAt: nowIso() })
      .where(eq(profiles.userId, userId));
  });
  await audit(db, {
    actorId: userId,
    action: 'contest.set_primary',
    resourceType: 'position',
    resourceId: positionId,
  });
  return listContests(db, userId);
}

export async function archiveContest(db: Db, userId: string, contestId: string): Promise<ContestSummary[]> {
  const rows = await db
    .select({ id: contests.id })
    .from(contests)
    .where(and(eq(contests.id, contestId), eq(contests.ownerId, userId)))
    .limit(1);
  if (!rows[0]) throw notFound('Concurso não encontrado.');
  await db.transaction(async (tx) => {
    await tx
      .update(contests)
      .set({ status: 'archived', updatedAt: nowIso() })
      .where(eq(contests.id, contestId));
    const prof = await tx
      .select({ active: profiles.activePositionId, contestId: positions.contestId })
      .from(profiles)
      .leftJoin(positions, eq(positions.id, profiles.activePositionId))
      .where(eq(profiles.userId, userId))
      .limit(1);
    if (prof[0]?.contestId === contestId) {
      await tx
        .update(profiles)
        .set({ activePositionId: null, updatedAt: nowIso() })
        .where(eq(profiles.userId, userId));
    }
  });
  await audit(db, {
    actorId: userId,
    action: 'contest.archived',
    resourceType: 'contest',
    resourceId: contestId,
  });
  return listContests(db, userId);
}
