/** D023 — vários concursos: troca do concurso ativo, reaproveitamento de curso, versões e Estúdio das aulas. */
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { freshDatabase, grantGeminiKey, signupUser, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import {
  aiUsage,
  lessonProgress,
  lessons,
  lessonVersions,
  syllabusSubjects,
  syllabusTopics,
} from '../../server/db/schema.js';
import { setSetting } from '../../server/services/settings.js';
import * as academia from '../../server/services/academia.js';
import { newId } from '../../server/security/crypto.js';
import { fakeGeminiAcademia, LESSON } from '../fixtures/demo-ai.js';

let db: Db;
let client: TestClient;
let userId: string;
let posA: string;
let posB: string;

async function subject(pid: string, name: string, topics: string[], order = 0) {
  const id = newId();
  await db
    .insert(syllabusSubjects)
    .values({ id, positionId: pid, name, weight: 1, questions: 10, page: 1, sortOrder: order });
  await db
    .insert(syllabusTopics)
    .values(topics.map((label, i) => ({ id: newId(), subjectId: id, label, page: 1, sortOrder: i })));
  return id;
}

const ADM_TOPICS = ['Princípios', 'Atos administrativos', 'Poderes', 'Agentes públicos', 'Licitações'];

beforeEach(async () => {
  db = (await freshDatabase()).db;
  client = new TestClient();
  userId = (await signupUser(client, 'multi@exemplo.com')).json.data.user.id;
  await grantGeminiKey(userId);
  await setSetting(db, 'gemini.model', 'modelo-a', userId);
  process.env.GEMINI_API_KEY = 'chave-gemini-teste-abcdefghijklmnop';
  posA = (await client.call('POST', '/api/contests', { agency: 'TRF', positionName: 'Analista' })).json.data
    .positionId;
  posB = (
    await client.call('POST', '/api/contests', { agency: 'TRE', positionName: 'Técnico', makePrimary: false })
  ).json.data.positionId;
});

describe('concurso ativo', () => {
  it('trocar o concurso muda o que a Academia mostra', async () => {
    await subject(posA, 'Direito Administrativo', ADM_TOPICS);
    await subject(posB, 'Noções de Direito Administrativo', ADM_TOPICS);
    expect((await client.call('GET', '/api/academia')).json.data.contest.agency).toBe('TRF');
    const r = await client.call('POST', `/api/contests/positions/${posB}/primary`);
    expect(r.status).toBe(200);
    expect(r.json.data.find((c: { isPrimary: boolean }) => c.isPrimary).positionId).toBe(posB);
    const acad = (await client.call('GET', '/api/academia')).json.data;
    expect(acad.contest.agency).toBe('TRE');
    expect(acad.subjects.map((s: { name: string }) => s.name)).toEqual(['Noções de Direito Administrativo']);
  });

  it('não permite ativar concurso de outra conta (404)', async () => {
    const other = new TestClient();
    await signupUser(other, 'outra@exemplo.com');
    expect((await other.call('POST', `/api/contests/positions/${posB}/primary`)).status).toBe(404);
  });
});

describe('reaproveitar curso entre concursos', () => {
  it('oferece a disciplina equivalente e copia o curso sem chamar a IA', async () => {
    const a = await subject(posA, 'Direito Administrativo', ADM_TOPICS);
    const b = await subject(posB, 'Noções de Direito Administrativo', [
      ...ADM_TOPICS.slice(0, 4),
      'Improbidade administrativa',
    ]);
    const course = await academia.structureSubject(db, userId, a, fakeGeminiAcademia());
    const l1 = course.modules[0]!.lessons[0]!.id;
    await academia.generateLesson(db, userId, l1, fakeGeminiAcademia());
    await academia.recordStep(db, userId, l1, 'introducao');

    await client.call('POST', `/api/contests/positions/${posB}/primary`);
    const offer = (await client.call('GET', '/api/academia')).json.data.subjects[0].reuse;
    expect(offer).toMatchObject({ sourceSubjectId: a, sourceSubjectName: 'Direito Administrativo' });
    expect(offer.topicsTotal).toBe(5);
    expect(offer.missingTopics).toEqual(['Improbidade administrativa']);

    const usage = async () => (await db.select().from(aiUsage)).length;
    const before = await usage();
    expect(before).toBeGreaterThan(0); // as gerações anteriores foram registradas
    const r = await client.call('POST', `/api/academia/subjects/${b}/reuse`, { sourceSubjectId: a });
    expect(r.status).toBe(200);
    expect(await usage()).toBe(before); // nenhuma chamada de IA registrada
    const copied = r.json.data;
    expect(copied.subject.status).toBe('ready');
    expect(copied.modules.at(-1).title).toBe('Tópicos exclusivos deste edital');
    expect(copied.warnings.join(' ')).toMatch(/sem uso de IA/);
    // a aula escrita e o progresso vieram junto; o original continua intacto
    const copiedLessons = await db.select().from(lessons).where(eq(lessons.subjectId, b));
    const written = copiedLessons.find((l) => l.contentJson);
    expect(written).toBeTruthy();
    expect(written!.quizStatus).toBe('none');
    const prog = await db.select().from(lessonProgress).where(eq(lessonProgress.lessonId, written!.id));
    expect(prog).toHaveLength(1);
    expect((await db.select().from(lessons).where(eq(lessons.subjectId, a))).length).toBe(
      course.modules.flatMap((m) => m.lessons).length,
    );
    // nunca sobrescreve: segunda cópia é recusada
    expect(
      (await client.call('POST', `/api/academia/subjects/${b}/reuse`, { sourceSubjectId: a })).status,
    ).toBe(409);
  });

  it('recusa disciplinas não equivalentes, do mesmo concurso ou de outra conta', async () => {
    const a = await subject(posA, 'Direito Administrativo', ADM_TOPICS);
    const a2 = await subject(posA, 'Direito Constitucional', ['Direitos fundamentais'], 1);
    const b = await subject(posB, 'Matemática', ['Frações']);
    await academia.structureSubject(db, userId, a, fakeGeminiAcademia());
    expect(
      (await client.call('POST', `/api/academia/subjects/${b}/reuse`, { sourceSubjectId: a })).status,
    ).toBe(422);
    expect(
      (await client.call('POST', `/api/academia/subjects/${a2}/reuse`, { sourceSubjectId: a })).status,
    ).toBe(422);
    const other = new TestClient();
    await signupUser(other, 'intrusa@exemplo.com');
    expect(
      (await other.call('POST', `/api/academia/subjects/${b}/reuse`, { sourceSubjectId: a })).status,
    ).toBe(404);
  });
});

describe('versões e Estúdio das aulas', () => {
  async function lesson() {
    const a = await subject(posA, 'Direito Administrativo', ADM_TOPICS);
    const course = await academia.structureSubject(db, userId, a, fakeGeminiAcademia());
    return course.modules[0]!.lessons[0]!.id;
  }

  it('reescrever guarda a versão anterior e restaurar não usa IA', async () => {
    const id = await lesson();
    const v1 = await academia.generateLesson(db, userId, id, fakeGeminiAcademia(), 'basico');
    expect(v1.version).toBe(1);
    expect(v1.content?.mindMap?.root).toBe('Ato administrativo');
    expect(v1.content?.sections[0]?.checkpoint?.question).toMatch(/locação/);
    const v2 = await academia.generateLesson(db, userId, id, fakeGeminiAcademia(), 'avancado');
    expect(v2.version).toBe(2);
    expect(v2.versions.map((v) => [v.version, v.level, v.current])).toEqual([
      [2, 'avancado', true],
      [1, 'basico', false],
    ]);
    const r = await client.call('POST', `/api/lessons/${id}/versions/1/restore`);
    expect(r.status).toBe(200);
    expect(r.json.data.version).toBe(1);
    expect(r.json.data.level).toBe('basico');
    expect(r.json.data.versions).toHaveLength(2);
    expect((await client.call('POST', `/api/lessons/${id}/versions/9/restore`)).status).toBe(404);
  });

  it('Estúdio de aula antiga é gerado uma vez a partir do texto salvo', async () => {
    const id = await lesson();
    // simula aula escrita antes do Estúdio (Professor v2)
    await db
      .update(lessons)
      .set({ status: 'ready', contentJson: JSON.stringify(LESSON), version: 1, level: 'intermediario' })
      .where(eq(lessons.id, id));
    const before = await academia.getLesson(db, userId, id);
    expect(before.hasStudio).toBe(false);
    expect(before.content?.mindMap).toBeNull();
    const calls: string[] = [];
    const after = await academia.generateStudio(db, userId, id, fakeGeminiAcademia(calls));
    expect(calls.length).toBe(1);
    expect(after.hasStudio).toBe(true);
    expect(after.content?.infographic?.blocks.length).toBeGreaterThanOrEqual(3);
    expect(after.content?.sections.filter((s) => s.checkpoint).length).toBe(4);
    expect(after.content?.sections[0]?.body).toBe(LESSON.sections[0]!.body); // teoria intacta
    const saved = await db.select().from(lessonVersions).where(eq(lessonVersions.lessonId, id));
    expect(saved).toHaveLength(1);
    expect(JSON.parse(saved[0]!.contentJson).mindMap.root).toBe('Ato administrativo');
    // segunda chamada: já existe, nenhuma nova chamada à IA
    await academia.generateStudio(db, userId, id, fakeGeminiAcademia(calls));
    expect(calls.length).toBe(1);
  });

  it('isolamento: outra conta não restaura nem gera Estúdio', async () => {
    const id = await lesson();
    await academia.generateLesson(db, userId, id, fakeGeminiAcademia());
    const other = new TestClient();
    await signupUser(other, 'curiosa@exemplo.com');
    expect((await other.call('POST', `/api/lessons/${id}/versions/1/restore`)).status).toBe(404);
    expect((await other.call('POST', `/api/lessons/${id}/studio`)).status).not.toBe(200);
  });
});
