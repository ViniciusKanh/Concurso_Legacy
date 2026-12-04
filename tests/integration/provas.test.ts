import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { freshDatabase, signupUser, grantGeminiKey, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import { profiles, syllabusSubjects, syllabusTopics } from '../../server/db/schema.js';
import { getModelChain, setSetting } from '../../server/services/settings.js';
import * as provas from '../../server/services/provas.js';
import * as academia from '../../server/services/academia.js';
import { searchWikipedia } from '../../server/research/wikipedia.js';
import { powerScore, tutorScore, uploadPoll } from '../../server/ai/gemini.js';
import { newId } from '../../server/security/crypto.js';
import { fakeGeminiAcademia } from '../fixtures/demo-ai.js';

let db: Db;
let client: TestClient;
let userId: string;
let positionId: string;
let adm: string;
const PDF = new Uint8Array(Buffer.from('%PDF-1.7\n' + 'caderno de prova '.repeat(300) + '\n%%EOF'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

beforeEach(async () => {
  db = (await freshDatabase()).db;
  client = new TestClient();
  userId = (await signupUser(client, 'provas@exemplo.com')).json.data.user.id;
  await grantGeminiKey(userId);
  positionId = (await client.call('POST', '/api/contests', { agency: 'TRF', positionName: 'Analista' })).json
    .data.positionId;
  await db.update(profiles).set({ activePositionId: positionId }).where(eq(profiles.userId, userId));
  await setSetting(db, 'gemini.model', 'modelo-a', userId);
  process.env.GEMINI_API_KEY = 'chave-gemini-teste-abcdefghijklmnop';
  uploadPoll.ms = 0;
  adm = newId();
  await db.insert(syllabusSubjects).values({
    id: adm,
    positionId,
    name: 'Direito Administrativo',
    weight: 1,
    questions: 30,
    page: 1,
    sortOrder: 0,
  });
  await db
    .insert(syllabusTopics)
    .values({ id: newId(), subjectId: adm, label: 'Atos administrativos', page: 1, sortOrder: 0 });
  await db.insert(syllabusSubjects).values({
    id: newId(),
    positionId,
    name: 'Língua Portuguesa',
    weight: 1,
    questions: 20,
    page: 1,
    sortOrder: 1,
  });
});

async function importAndAnalyze() {
  const up = await client.call('POST', '/api/provas', {
    fileName: 'prova.pdf',
    sizeBytes: PDF.byteLength,
    sha256: sha(PDF),
  });
  expect(up.status).toBe(201);
  await provas.putExamChunk(db, userId, up.json.data.id, 0, PDF);
  await provas.finalizeExam(db, userId, up.json.data.id);
  return provas.analyzeExam(db, userId, up.json.data.id, fakeGeminiAcademia());
}

describe('Provas anteriores e Mapa de Incidência', () => {
  it('sem provas, mostra a distribuição do edital identificada como tal', async () => {
    const r = (await client.call('GET', '/api/incidencia')).json.data;
    expect(r.source).toBe('edital');
    expect(r.bySubject[0]).toMatchObject({ name: 'Direito Administrativo', share: 0.6 });
  });

  it('classifica as questões, apaga o PDF e calcula incidência e tendência deterministicamente', async () => {
    for (let i = 0; i < 4; i++) {
      const e = await importAndAnalyze();
      expect(e.error ?? e.status).toBe('analyzed');
      expect(e.questionCount).toBeGreaterThanOrEqual(10); // anulada não conta
    }
    const r = await provas.getIncidence(db, userId, {});
    expect(r.source).toBe('provas');
    expect(r.summary.exams).toBe(4);
    expect(r.bySubject[0]!.name).toBe('Direito Administrativo');
    expect(r.bySubject.some((b) => b.subjectId === null)).toBe(true); // "Outra"
    const total = r.bySubject.reduce((a, b) => a + b.count, 0);
    expect(total).toBe(r.summary.questions);
    const lic = r.byTopic.find((t) => t.topic === 'Licitações')!;
    expect(lic.trend).toBe('up');
    expect(r.evolution.map((e) => e.year)).toEqual([2021, 2022, 2023, 2024]);
    expect(r.insights.join(' ')).toMatch(/concentra/);
    const last3 = await provas.getIncidence(db, userId, { lastYears: 3 });
    expect(last3.summary.exams).toBe(3);
    // isolamento entre usuários
    const other = new TestClient('10.0.0.7');
    await signupUser(other, 'outro@exemplo.com');
    expect((await other.call('DELETE', `/api/provas/${r.exams[0]!.id}`)).status).toBe(404);
  });
});

describe('Modelos por papel, nível da aula e Wikipédia', () => {
  it('ordena por capacidade e monta a cadeia papel → ativo → reserva', async () => {
    expect(powerScore('gemini-4-argon')).toBeGreaterThan(powerScore('gemini-3.8-flash'));
    expect(powerScore('gemini-3.8-flash')).toBeGreaterThan(powerScore('gemini-3.5-flash-lite'));
    expect(tutorScore('gemini-3.8-flash')).toBeGreaterThan(tutorScore('gemini-4-argon'));
    await setSetting(db, 'gemini.fallbackModel', 'modelo-b', userId);
    await setSetting(db, 'gemini.contentModel', 'modelo-forte', userId);
    expect(await getModelChain(db, 'content')).toEqual(['modelo-forte', 'modelo-a', 'modelo-b']);
    expect(await getModelChain(db, 'tutor')).toEqual(['modelo-a', 'modelo-b']);
  });

  it('sugere o nível pelo diagnóstico e grava o nível escolhido na aula', async () => {
    const course = await academia.structureSubject(db, userId, adm, fakeGeminiAcademia());
    const lessonId = course.modules[0]!.lessons[0]!.id;
    const l = await academia.generateLesson(db, userId, lessonId, fakeGeminiAcademia(), 'avancado');
    expect(l.level).toBe('avancado');
    expect(l.suggestedLevel.level).toBe('basico'); // conta sem diagnóstico
  });

  it('busca leitura complementar na Wikipédia e ignora desambiguação', async () => {
    const fake = (async (input: unknown) => {
      const url = String(input);
      if (url.includes('/search/page'))
        return new Response(
          JSON.stringify({
            pages: [
              { key: 'Ato_administrativo', title: 'Ato administrativo' },
              { key: 'Ato', title: 'Ato' },
            ],
          }),
        );
      if (url.endsWith('/Ato_administrativo'))
        return new Response(
          JSON.stringify({
            type: 'standard',
            title: 'Ato administrativo',
            extract: 'Ato administrativo é...',
            content_urls: { desktop: { page: 'https://pt.wikipedia.org/wiki/Ato_administrativo' } },
          }),
        );
      return new Response(JSON.stringify({ type: 'disambiguation', extract: 'x' }));
    }) as unknown as typeof fetch;
    const r = await searchWikipedia('ato administrativo', 3, fake);
    expect(r).toEqual([
      {
        title: 'Ato administrativo',
        extract: 'Ato administrativo é...',
        url: 'https://pt.wikipedia.org/wiki/Ato_administrativo',
      },
    ]);
  });
});
