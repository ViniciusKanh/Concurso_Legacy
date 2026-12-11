import { eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import {
  aiUsage,
  appSecrets,
  auditEvents,
  authTokens,
  contests,
  positions,
  profilePhotos,
  oracleConversations,
  tutorAssignments,
  tutorDuels,
  tutors,
  oracleMessages,
  editais,
  editalChunks,
  syllabusSubjects,
  syllabusTopics,
  profiles,
  progressEvents,
  sessions,
  systemSettings,
  userAchievements,
  users,
  xpEvents,
  walletEvents,
  boardReports,
  attempts,
  attemptAnswers,
  flashcards,
  lessons,
  lessonProgress,
  courseModules,
  pastExams,
  studyPlans,
  userSecrets,
  contentReports,
  pastExamChunks,
  pastQuestions,
} from '../db/schema.js';
import { purgeSubjects } from './academia.js';
import { audit } from './audit.js';
import { exportOracle } from './oracle.js';
import { exportTutors } from './tutors.js';
import { getProfile } from './profile.js';
import { listContests } from './contests.js';

/** Exportação dos dados próprios (RF17). Não inclui hashes de senha nem tokens. */
export async function exportAccount(db: Db, userId: string) {
  const user = (
    await db
      .select({ email: users.email, createdAt: users.createdAt, emailVerifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
  )[0];
  const data = {
    exportedAt: new Date().toISOString(),
    format: 'concurso-legacy-export-v1',
    account: user,
    profile: await getProfile(db, userId),
    photo: await (async () => {
      const p = await db.select().from(profilePhotos).where(eq(profilePhotos.userId, userId)).limit(1);
      return p[0] ? `data:${p[0].mime};base64,${Buffer.from(p[0].data).toString('base64')}` : null;
    })(),
    contests: await listContests(db, userId),
    oracle: await exportOracle(db, userId),
    tutors: await exportTutors(db, userId),
    editais: (await db.select().from(editais).where(eq(editais.ownerId, userId))).map(
      ({ extractionJson, ...rest }) => ({
        ...rest,
        extraction: extractionJson ? JSON.parse(extractionJson) : null,
      }),
    ),
    academia: {
      modules: await db.select().from(courseModules).where(eq(courseModules.ownerId, userId)),
      lessons: (await db.select().from(lessons).where(eq(lessons.ownerId, userId))).map(
        ({ contentJson, ...l }) => ({
          ...l,
          content: contentJson ? JSON.parse(contentJson) : null,
        }),
      ),
      progress: await db.select().from(lessonProgress).where(eq(lessonProgress.userId, userId)),
      flashcards: await db.select().from(flashcards).where(eq(flashcards.userId, userId)),
    },
    attempts: await Promise.all(
      (await db.select().from(attempts).where(eq(attempts.userId, userId))).map(async (a) => ({
        ...a,
        answers: await db.select().from(attemptAnswers).where(eq(attemptAnswers.attemptId, a.id)),
      })),
    ),
    boardReports: await db.select().from(boardReports).where(eq(boardReports.ownerId, userId)),
    pastExams: await Promise.all(
      (await db.select().from(pastExams).where(eq(pastExams.ownerId, userId))).map(async (x) => ({
        ...x,
        questions: await db.select().from(pastQuestions).where(eq(pastQuestions.examId, x.id)),
      })),
    ),
    studyPlans: await db.select().from(studyPlans).where(eq(studyPlans.userId, userId)),
    reports: await db.select().from(contentReports).where(eq(contentReports.userId, userId)),
    // Chaves de API: só a existência e os 4 últimos caracteres (nunca o valor).
    apiKeys: (await db.select().from(userSecrets).where(eq(userSecrets.userId, userId))).map((k) => ({
      name: k.name,
      last4: k.last4,
      updatedAt: k.updatedAt,
    })),
    wallet: await db.select().from(walletEvents).where(eq(walletEvents.userId, userId)),
    progressEvents: await db.select().from(progressEvents).where(eq(progressEvents.userId, userId)),
    xpEvents: await db.select().from(xpEvents).where(eq(xpEvents.userId, userId)),
    achievements: await db.select().from(userAchievements).where(eq(userAchievements.userId, userId)),
    activity: await db
      .select({
        action: auditEvents.action,
        resourceType: auditEvents.resourceType,
        createdAt: auditEvents.createdAt,
      })
      .from(auditEvents)
      .where(eq(auditEvents.actorId, userId)),
  };
  await audit(db, { actorId: userId, action: 'account.exported', resourceType: 'user', resourceId: userId });
  return data;
}

/**
 * Exclusão efetiva da conta. Remove explicitamente os registros filhos (não depende apenas de
 * ON DELETE CASCADE, cuja aplicação depende de PRAGMA foreign_keys na conexão).
 */
export async function deleteAccount(db: Db, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const owned = await tx.select({ id: contests.id }).from(contests).where(eq(contests.ownerId, userId));
    const contestIds = owned.map((c) => c.id);
    await tx.update(profiles).set({ activePositionId: null }).where(eq(profiles.userId, userId));
    // Salão dos Mestres (D024): designações antes das disciplinas; Mestres depois das conversas.
    await tx.delete(tutorAssignments).where(eq(tutorAssignments.ownerId, userId));
    // Academia, Arena e gamificação (exclusão explícita).
    const myAttempts = (
      await tx.select({ id: attempts.id }).from(attempts).where(eq(attempts.userId, userId))
    ).map((a) => a.id);
    if (myAttempts.length)
      await tx.delete(attemptAnswers).where(inArray(attemptAnswers.attemptId, myAttempts));
    await tx.delete(attempts).where(eq(attempts.userId, userId));
    await tx.delete(boardReports).where(eq(boardReports.ownerId, userId));
    const myExams = (
      await tx.select({ id: pastExams.id }).from(pastExams).where(eq(pastExams.ownerId, userId))
    ).map((x) => x.id);
    if (myExams.length) {
      await tx.delete(pastQuestions).where(inArray(pastQuestions.examId, myExams));
      await tx.delete(pastExamChunks).where(inArray(pastExamChunks.examId, myExams));
    }
    await tx.delete(pastExams).where(eq(pastExams.ownerId, userId));
    await tx.delete(walletEvents).where(eq(walletEvents.userId, userId));
    await tx.delete(xpEvents).where(eq(xpEvents.userId, userId));
    await tx.delete(progressEvents).where(eq(progressEvents.userId, userId));
    await tx.delete(userAchievements).where(eq(userAchievements.userId, userId));
    const ownEditais = await tx.select({ id: editais.id }).from(editais).where(eq(editais.ownerId, userId));
    if (ownEditais.length) {
      await tx.delete(editalChunks).where(
        inArray(
          editalChunks.editalId,
          ownEditais.map((x) => x.id),
        ),
      );
    }
    if (contestIds.length) {
      const posIds = (
        await tx.select({ id: positions.id }).from(positions).where(inArray(positions.contestId, contestIds))
      ).map((x) => x.id);
      if (posIds.length) {
        const subj = (
          await tx
            .select({ id: syllabusSubjects.id })
            .from(syllabusSubjects)
            .where(inArray(syllabusSubjects.positionId, posIds))
        ).map((x) => x.id);
        await purgeSubjects(tx, subj);
        if (subj.length) await tx.delete(syllabusTopics).where(inArray(syllabusTopics.subjectId, subj));
        await tx.delete(syllabusSubjects).where(inArray(syllabusSubjects.positionId, posIds));
      }
    }
    await tx.delete(editais).where(eq(editais.ownerId, userId));
    await tx.delete(studyPlans).where(eq(studyPlans.userId, userId));
    await tx.delete(userSecrets).where(eq(userSecrets.userId, userId));
    await tx.delete(contentReports).where(eq(contentReports.userId, userId));
    if (contestIds.length) {
      await tx.delete(positions).where(inArray(positions.contestId, contestIds));
      await tx.delete(contests).where(inArray(contests.id, contestIds));
    }
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await tx.delete(authTokens).where(eq(authTokens.userId, userId));
    const convs = await tx
      .select({ id: oracleConversations.id })
      .from(oracleConversations)
      .where(eq(oracleConversations.userId, userId));
    if (convs.length) {
      await tx.delete(oracleMessages).where(
        inArray(
          oracleMessages.conversationId,
          convs.map((c) => c.id),
        ),
      );
      await tx.delete(oracleConversations).where(eq(oracleConversations.userId, userId));
    }
    await tx.delete(tutorDuels).where(eq(tutorDuels.ownerId, userId));
    await tx.delete(tutors).where(eq(tutors.ownerId, userId));
    await tx.delete(profilePhotos).where(eq(profilePhotos.userId, userId));
    await tx.delete(profiles).where(eq(profiles.userId, userId));
    await tx.update(auditEvents).set({ actorId: null }).where(eq(auditEvents.actorId, userId));
    await tx.update(aiUsage).set({ userId: null }).where(eq(aiUsage.userId, userId));
    await tx.update(systemSettings).set({ updatedBy: null }).where(eq(systemSettings.updatedBy, userId));
    await tx.update(appSecrets).set({ updatedBy: null }).where(eq(appSecrets.updatedBy, userId));
    await tx.delete(users).where(eq(users.id, userId));
  });
  await audit(db, { actorId: null, action: 'account.deleted', resourceType: 'user', resourceId: userId });
}
