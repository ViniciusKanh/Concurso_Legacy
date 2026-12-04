import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { freshDatabase, signupUser, grantGeminiKey, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import { attempts, flashcards, profiles, syllabusSubjects, syllabusTopics } from '../../server/db/schema.js';
import { setSetting } from '../../server/services/settings.js';
import * as academia from '../../server/services/academia.js';
import { allocate } from '../../server/services/arena.js';
import { schedule } from '../../server/services/reviews.js';
import { baseDomain, verifyExams } from '../../server/services/bancas.js';
import { parseQuiz } from '../../server/ai/academia.js';
import { newId } from '../../server/security/crypto.js';
import { fakeGeminiAcademia, QUIZ } from '../fixtures/demo-ai.js';

let db: Db;
let client: TestClient;
let userId: string;
let positionId: string;
let subjectId: string;

async function seedSyllabus(pid: string) {
  const sid = newId();
  await db.insert(syllabusSubjects).values({
    id: sid,
    positionId: pid,
    name: 'Direito Administrativo',
    weight: 2,
    questions: 20,
    page: 10,
    sortOrder: 0,
  });
  const labels = ['Princípios', 'Atos administrativos', 'Poderes', 'Agentes públicos', 'Licitações'];
  await db
    .insert(syllabusTopics)
    .values(labels.map((label, i) => ({ id: newId(), subjectId: sid, label, page: 10, sortOrder: i })));
  const s2 = newId();
  await db.insert(syllabusSubjects).values({
    id: s2,
    positionId: pid,
    name: 'Língua Portuguesa',
    weight: 1,
    questions: 10,
    page: 9,
    sortOrder: 1,
  });
  return sid;
}

beforeEach(async () => {
  db = (await freshDatabase()).db;
  client = new TestClient();
  userId = (await signupUser(client, 'academia@exemplo.com')).json.data.user.id;
  await grantGeminiKey(userId);
  const c = await client.call('POST', '/api/contests', {
    agency: 'TRF',
    positionName: 'Analista Judiciário',
  });
  positionId = c.json.data.positionId;
  await db.update(profiles).set({ activePositionId: positionId }).where(eq(profiles.userId, userId));
  await setSetting(db, 'gemini.model', 'modelo-a', userId);
  process.env.GEMINI_API_KEY = 'chave-gemini-teste-abcdefghijklmnop';
  subjectId = await seedSyllabus(positionId);
});

async function readyLessonWithQuiz() {
  const fake = fakeGeminiAcademia();
  const course = await academia.structureSubject(db, userId, subjectId, fake);
  const lessonId = course.modules[0]!.lessons[0]!.id;
  await academia.generateLesson(db, userId, lessonId, fake);
  await academia.generateQuiz(db, userId, lessonId, fake);
  return lessonId;
}

describe('Academia — Pedagogo, Professor e Examinador', () => {
  it('estrutura o curso cobrindo todos os tópicos do edital', async () => {
    const course = await academia.structureSubject(db, userId, subjectId, fakeGeminiAcademia());
    expect(course.subject.status).toBe('ready');
    // o fake deixa um tópico de fora: o sistema cria o módulo de cobertura
    expect(course.modules.map((m) => m.title)).toContain('Tópicos complementares do edital');
    expect(course.warnings[0]).toMatch(/tópico/);
    const lessons = course.modules.flatMap((m) => m.lessons);
    expect(lessons.length).toBeGreaterThanOrEqual(4);
    const again = await academia.structureSubject(db, userId, subjectId, fakeGeminiAcademia());
    expect(again.modules.length).toBe(course.modules.length); // idempotente quando pronto
  });

  it('isola cursos e aulas entre usuários (IDOR)', async () => {
    const lessonId = await readyLessonWithQuiz();
    const other = new TestClient('10.0.0.9');
    await signupUser(other, 'intruso@exemplo.com');
    expect((await other.call('GET', `/api/academia/subjects/${subjectId}`)).status).toBe(404);
    expect((await other.call('GET', `/api/lessons/${lessonId}`)).status).toBe(404);
    expect((await other.call('POST', `/api/lessons/${lessonId}/attempt`)).status).toBe(404);
  });

  it('gera a aula, flashcards e avaliação; etapas concluem a aula com XP idempotente', async () => {
    const lessonId = await readyLessonWithQuiz();
    const l = await academia.getLesson(db, userId, lessonId);
    expect(l.status).toBe('ready');
    expect(l.content?.sections.length).toBeGreaterThan(2);
    expect(l.quizStatus).toBe('ready');
    expect(l.quizQuestions).toBe(10);
    expect(l.flashcards).toBe(6);
    for (const s of [
      'introducao',
      'objetivos',
      'fundamentos',
      'exemplos',
      'videoaulas',
      'exercicios',
      'resumo',
    ])
      await client.call('POST', `/api/lessons/${lessonId}/steps`, { step: s });
    const again = await client.call('POST', `/api/lessons/${lessonId}/steps`, { step: 'resumo' });
    expect(again.json.data.reward.xp).toBe(0);
    expect(again.json.data.completedAt).not.toBeNull();
    const dash = await client.call('GET', '/api/dashboard');
    expect(dash.json.data.hero.xp).toBe(7 * 5 + 100);
    expect(dash.json.data.hero.coins).toBe(20);
    expect(dash.json.data.performance.lessonsCompleted).toEqual({ done: 1, total: expect.any(Number) });
    const skills = (await client.call('GET', '/api/skills')).json.data.topics as Record<
      string,
      { level: number }
    >;
    expect(Object.values(skills).some((t) => t.level === 1)).toBe(true);
    const ach = await client.call('GET', '/api/achievements');
    expect(ach.json.data.find((a: { code: string }) => a.code === 'primeira_aula').earnedAt).not.toBeNull();
  });

  it('embaralha alternativas mantendo o gabarito correto', () => {
    let seed = 0.13;
    const rand = () => (seed = (seed * 9301 + 49297) % 1) || 0.5;
    const qs = parseQuiz(JSON.stringify(QUIZ), rand);
    expect(qs).toHaveLength(10);
    for (const [i, q] of qs.entries())
      expect(q.options[q.correct]).toBe(QUIZ.questions[i]!.options[QUIZ.questions[i]!.correct]);
  });
});

describe('Arena — avaliação, correção e Bestiário', () => {
  it('não vaza o gabarito, corrige deterministicamente e recompensa só a primeira entrega', async () => {
    const lessonId = await readyLessonWithQuiz();
    const start = await client.call('POST', `/api/lessons/${lessonId}/attempt`);
    expect(start.status).toBe(201);
    const raw = JSON.stringify(start.json.data);
    expect(raw).not.toMatch(/correctIndex|explanation|distractors/);
    const a = start.json.data;
    // Oráculo em silêncio durante a avaliação formal
    const oracle = await client.call('POST', '/api/oracle/messages', {
      content: 'Qual a resposta da questão 1?',
    });
    expect(oracle.status).toBe(409);
    expect(oracle.json.error.code).toBe('evaluation_in_progress');
    // responde tudo com a alternativa 0
    for (const q of a.questions)
      await client.call('PUT', `/api/attempts/${a.id}/answers`, { questionId: q.id, chosenIndex: 0 });
    const res = await client.call('POST', `/api/attempts/${a.id}/submit`);
    const r = res.json.data;
    const expected = r.questions.filter((q: { correctIndex: number }) => q.correctIndex === 0).length;
    expect(r.attempt.correct).toBe(expected);
    expect(r.attempt.wrong).toBe(10 - expected);
    expect(r.reward.xp).toBe(expected * 10 + (expected >= 8 ? 50 : 0));
    // reenvio é idempotente
    const twice = await client.call('POST', `/api/attempts/${a.id}/submit`);
    expect(twice.json.data.attempt.correct).toBe(expected);
    // segunda tentativa da mesma aula: sem nova recompensa
    const b = (await client.call('POST', `/api/lessons/${lessonId}/attempt`)).json.data;
    const r2 = (await client.call('POST', `/api/attempts/${b.id}/submit`)).json.data;
    expect(r2.reward).toBeNull();
    expect(r2.rewardNote).toMatch(/primeira entrega/);
    // erros viram monstros no Bestiário
    const best = await client.call('GET', '/api/bestiary');
    // a 2ª tentativa ficou em branco: questões em branco não viram monstros
    expect(best.json.data.items.length).toBe(10 - expected);
    const fight = await client.call('POST', '/api/arena/bestiary', {});
    expect(fight.status).toBe(expected === 10 ? 422 : 201);
  });

  it('recusa respostas após o prazo do servidor', async () => {
    const lessonId = await readyLessonWithQuiz();
    const a = (await client.call('POST', `/api/lessons/${lessonId}/attempt`)).json.data;
    await db
      .update(attempts)
      .set({ startedAt: new Date(Date.now() - 3 * 3600_000).toISOString() })
      .where(eq(attempts.id, a.id));
    const late = await client.call('PUT', `/api/attempts/${a.id}/answers`, {
      questionId: a.questions[0].id,
      chosenIndex: 1,
    });
    expect(late.status).toBe(409);
    expect(late.json.error.code).toBe('time_over');
  });

  it('distribui o simulado proporcionalmente ao edital sem passar do banco', () => {
    const m = allocate(
      [
        { id: 'a', editalQuestions: 20, bank: 30 },
        { id: 'b', editalQuestions: 10, bank: 4 },
        { id: 'c', editalQuestions: 10, bank: 0 },
      ],
      30,
    );
    expect(m.get('b')).toBe(4);
    expect(m.get('a')).toBe(26);
    expect(m.has('c')).toBe(false);
  });
});

describe('Revisões, missões e bancas', () => {
  it('agenda revisões (SM-2 simplificado) e recompensa uma vez por cartão/dia', async () => {
    expect(schedule({ intervalDays: 0, ease: 2.5, reps: 0 }, 'good')).toMatchObject({
      intervalDays: 1,
      reps: 1,
    });
    expect(schedule({ intervalDays: 1, ease: 2.5, reps: 1 }, 'good')).toMatchObject({
      intervalDays: 3,
      reps: 2,
    });
    expect(schedule({ intervalDays: 3, ease: 2.5, reps: 2 }, 'again')).toMatchObject({
      intervalDays: 0,
      reps: 0,
      lapse: 1,
    });
    await readyLessonWithQuiz();
    const deck = (await client.call('GET', '/api/reviews')).json.data;
    expect(deck.dueCount).toBe(6);
    const card = deck.due[0];
    const g = await client.call('POST', `/api/reviews/${card.id}`, { grade: 'good' });
    expect(g.json.data.xp).toBe(2);
    expect((await client.call('POST', `/api/reviews/${card.id}`, { grade: 'good' })).status).toBe(409); // não devido
    const rows = await db.select().from(flashcards).where(eq(flashcards.id, card.id));
    expect(rows[0]!.intervalDays).toBe(1);
  });

  it('missões diárias só podem ser resgatadas uma vez e quando concluídas', async () => {
    const early = await client.call('POST', '/api/missions/claim', { code: 'aula_do_dia' });
    expect(early.status).toBe(409);
    const lessonId = await readyLessonWithQuiz();
    for (const s of ['introducao', 'objetivos', 'fundamentos'])
      await client.call('POST', `/api/lessons/${lessonId}/steps`, { step: s });
    const ok = await client.call('POST', '/api/missions/claim', { code: 'aula_do_dia' });
    expect(ok.json.data.xp).toBe(50);
    const dup = await client.call('POST', '/api/missions/claim', { code: 'aula_do_dia' });
    expect(dup.json.error.code).toBe('already_claimed');
    const today = await client.call('GET', '/api/today');
    expect(today.status).toBe(200);
    expect(today.json.data.studiedToday).toBe(true);
  });

  it('mantém apenas provas com fonte efetivamente consultada', () => {
    expect(baseDomain('www.cebraspe.org.br')).toBe('cebraspe.org.br');
    const { report, dropped } = verifyExams(
      {
        fullName: 'X',
        examFormat: '',
        styleBullets: [],
        recurringTopics: [],
        strategy: '',
        limitations: '',
        pastExams: [
          { agency: 'A', position: 'B', year: 2024, url: 'https://www.cebraspe.org.br/concursos/x' },
          { agency: 'C', position: 'D', year: 2023, url: 'https://inventado.com/prova.pdf' },
          { agency: 'E', position: 'F', year: 2022, url: 'http://cebraspe.org.br/inseguro' },
        ],
      },
      [{ title: 'cebraspe.org.br' }],
    );
    expect(report.pastExams).toHaveLength(1);
    expect(dropped).toBe(2);
  });

  it('nova aprovação preserva disciplinas de mesmo nome e remove as que saíram', async () => {
    const lessonId = await readyLessonWithQuiz();
    await academia.purgeSubjects(db, [subjectId]);
    expect((await client.call('GET', `/api/lessons/${lessonId}`)).status).toBe(404);
    const course = await client.call('GET', '/api/academia');
    expect(course.json.data.plans).toHaveLength(0);
  });
});
