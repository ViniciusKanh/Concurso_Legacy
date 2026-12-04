/** v0.4 — preparação para o público: idade, e-mail (Gmail), chave por usuário, tetos, manutenção, relatos,
 * Revisor, plano versionado, questões oficiais, retenção e monitoramento. */
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { freshDatabase, signupUser, grantGeminiKey, strongPassword, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import {
  aiUsage,
  editais,
  editalChunks,
  errorEvents,
  profiles,
  questions,
  syllabusSubjects,
  syllabusTopics,
  users,
} from '../../server/db/schema.js';
import { setUserRole } from '../../server/services/admin.js';
import { clearPlatformCache, displayDocument } from '../../server/services/platform.js';
import { setEmailSenderForTests } from '../../server/auth/email.js';
import * as academia from '../../server/services/academia.js';
import * as arena from '../../server/services/arena.js';
import * as provas from '../../server/services/provas.js';
import * as reports from '../../server/services/reports.js';
import { recordError } from '../../server/services/monitoring.js';
import { runDailyCleanup } from '../../server/services/maintenance.js';
import { parseAnswerKey } from '../../server/ai/academia.js';
import { uploadPoll } from '../../server/ai/gemini.js';
import { newId, nowIso } from '../../server/security/crypto.js';
import { fakeGeminiAcademia } from '../fixtures/demo-ai.js';
import { ageOn } from '../../shared/domain/age.js';

let db: Db;
let mails: Array<{ to: string; subject: string; text: string }>;

beforeEach(async () => {
  db = (await freshDatabase()).db;
  clearPlatformCache();
  mails = [];
  setEmailSenderForTests(async (m) => {
    mails.push({ to: m.to, subject: m.subject, text: m.text });
  });
  uploadPoll.ms = 0;
  delete process.env.GEMINI_API_KEY;
  process.env.GEMINI_MODEL = 'modelo-a';
});
afterEach(() => {
  setEmailSenderForTests(null);
  delete process.env.GEMINI_MODEL;
});

const linkToken = (text: string) => /token=([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';

async function adminClient() {
  const a = new TestClient('10.1.0.1');
  const id = (await signupUser(a, 'admin@exemplo.com')).json.data.user.id as string;
  await setUserRole(db, 'admin@exemplo.com', 'admin');
  return { a, id };
}

async function withSyllabus(c: TestClient, userId: string) {
  const positionId = (await c.call('POST', '/api/contests', { agency: 'TRF', positionName: 'Analista' })).json
    .data.positionId as string;
  await db.update(profiles).set({ activePositionId: positionId }).where(eq(profiles.userId, userId));
  const adm = newId();
  await db.insert(syllabusSubjects).values([
    { id: adm, positionId, name: 'Direito Administrativo', weight: 1, questions: 30, page: 1, sortOrder: 0 },
    { id: newId(), positionId, name: 'Língua Portuguesa', weight: 1, questions: 20, page: 1, sortOrder: 1 },
  ]);
  await db.insert(syllabusTopics).values([
    { id: newId(), subjectId: adm, label: 'Atos administrativos', page: 1, sortOrder: 0 },
    { id: newId(), subjectId: adm, label: 'Licitações', page: 1, sortOrder: 1 },
  ]);
  return { positionId, adm };
}

describe('Idade mínima (18+)', () => {
  it('recusa cadastro de menor e pede a data a contas antigas', async () => {
    const c = new TestClient();
    const today = new Date();
    const minor = `${today.getFullYear() - 16}-01-01`;
    const r = await c.call('POST', '/api/auth/signup', {
      name: 'Jovem',
      email: 'jovem@exemplo.com',
      password: strongPassword,
      passwordConfirm: strongPassword,
      birthDate: minor,
      acceptTerms: true,
    });
    expect(r.status).toBe(422);
    expect(r.json.error.fields.birthDate).toMatch(/maiores de 18/);
    expect(ageOn('1996-03-15', '2026-03-14')).toBe(29);
    expect(ageOn('1996-03-15', '2026-03-15')).toBe(30);

    const old = new TestClient('10.0.0.3');
    const id = (await signupUser(old, 'antigo@exemplo.com')).json.data.user.id;
    await db.update(users).set({ birthDate: null }).where(eq(users.id, id));
    expect((await old.call('GET', '/api/auth/session')).json.data.user.age).toBe('pending');
    expect((await old.call('PUT', '/api/auth/birth-date', { birthDate: '1996-03-15' })).status).toBe(200);
    expect((await old.call('GET', '/api/auth/session')).json.data.user.age).toBe('adult');
    expect((await old.call('PUT', '/api/auth/birth-date', { birthDate: '1990-01-01' })).status).toBe(409);
  });
});

describe('E-mail pelo Gmail, verificação e chave Gemini do usuário', () => {
  it('envia verificação/recuperação, exige e-mail confirmado e a chave do próprio usuário', async () => {
    const { a } = await adminClient();
    // Sem Gmail configurado (desenvolvimento): não exige verificação.
    expect(
      (await a.call('PUT', '/api/admin/platform', { 'email.gmailUser': 'reino@gmail.com' })).status,
    ).toBe(200);
    expect(
      (await a.call('PUT', '/api/admin/secrets/GMAIL_APP_PASSWORD', { value: 'abcd efgh ijkl mnop' })).status,
    ).toBe(200);
    expect((await a.call('GET', '/api/public/info')).json.data.emailEnabled).toBe(true);
    const t = (await a.call('POST', '/api/admin/email/test', { to: 'destino@exemplo.com' })).json.data;
    expect(t).toMatchObject({ ok: true });
    expect(mails.at(-1)!.to).toBe('destino@exemplo.com');
    // o resultado fica salvo no banco e volta no painel
    expect(
      JSON.parse((await a.call('GET', '/api/admin/platform')).json.data.settings['status.emailTest']).ok,
    ).toBe(true);

    mails = [];
    const c = new TestClient('10.2.0.1');
    const userId = (await signupUser(c, 'aluno@exemplo.com')).json.data.user.id as string;
    expect(mails[0]!.subject).toMatch(/Confirme/);
    const { adm } = await withSyllabus(c, userId);

    // Sem e-mail confirmado: IA bloqueada com mensagem clara.
    const blocked = await c.call('POST', `/api/academia/subjects/${adm}/structure`);
    expect(blocked.json.error.code).toBe('email_unverified');
    expect(
      (await c.call('POST', '/api/auth/email/verify', { token: linkToken(mails[0]!.text) })).status,
    ).toBe(200);
    // Confirmado mas sem chave: pede a chave do próprio usuário (a da plataforma é só do admin).
    process.env.GEMINI_API_KEY = 'chave-da-plataforma-0000000000';
    const noKey = await c.call('POST', `/api/academia/subjects/${adm}/structure`);
    expect(noKey.json.error.code).toBe('gemini_key_missing');
    expect((await c.call('GET', '/api/me/ai')).json.data).toMatchObject({
      hasGeminiKey: false,
      emailVerificationPending: false,
    });

    // Recuperação de senha chega por e-mail.
    mails = [];
    await new TestClient('10.2.0.2').call('POST', '/api/auth/password/forgot', {
      email: 'aluno@exemplo.com',
    });
    expect(mails[0]!.subject).toMatch(/Recuperação/);
    expect(linkToken(mails[0]!.text).length).toBeGreaterThan(20);
  });
});

describe('Painel de uso da IA: tetos, interruptor e manutenção', () => {
  it('bloqueia ao atingir o teto global/por usuário e respeita a manutenção', async () => {
    const { a } = await adminClient();
    const c = new TestClient('10.3.0.1');
    const userId = (await signupUser(c, 'teto@exemplo.com')).json.data.user.id as string;
    await grantGeminiKey(userId);
    const { adm } = await withSyllabus(c, userId);
    await a.call('PUT', '/api/admin/platform', { 'ai.userDailyLimit': '2', 'ai.globalDailyLimit': '0' });
    const usage = (n: number) =>
      db.insert(aiUsage).values(
        Array.from({ length: n }, () => ({
          id: newId(),
          userId,
          provider: 'gemini' as const,
          operation: 'generateContent.professor',
          status: 'ok' as const,
          latencyMs: 1,
        })),
      );
    await usage(2);
    const r = await c.call('POST', `/api/academia/subjects/${adm}/structure`);
    expect(r.status).toBe(429);
    expect(r.json.error.code).toBe('ai_budget_user');
    await a.call('PUT', '/api/admin/platform', { 'ai.userDailyLimit': '0', 'ai.globalDailyLimit': '2' });
    expect((await c.call('POST', `/api/academia/subjects/${adm}/structure`)).json.error.code).toBe(
      'ai_budget_global',
    );
    await a.call('PUT', '/api/admin/platform', { 'ai.globalDailyLimit': '0', 'ai.enabled': 'false' });
    expect((await c.call('POST', `/api/academia/subjects/${adm}/structure`)).json.error.code).toBe(
      'ai_disabled',
    );

    const panel = (await a.call('GET', '/api/admin/platform')).json.data;
    expect(panel.usage.today.gemini).toBe(2);
    expect(panel.usage.byOperation[0]).toMatchObject({ operation: 'generateContent.professor', calls: 2 });
    expect(panel.usage.last14Days).toHaveLength(14);

    // Não-admin não acessa o painel.
    expect((await c.call('GET', '/api/admin/platform')).status).toBe(403);
    await a.call('PUT', '/api/admin/platform', {
      'site.maintenance': 'true',
      'site.maintenanceMessage': 'Voltamos às 10h.',
    });
    const m = await c.call('GET', '/api/dashboard');
    expect(m.status).toBe(503);
    expect(m.json.error.message).toBe('Voltamos às 10h.');
    expect((await a.call('GET', '/api/dashboard')).status).toBe(200); // admin continua
    expect((await c.call('GET', '/api/public/info')).json.data.maintenance).toBe(true);
  });

  it('documento do controlador fica mascarado por padrão e fora da auditoria', async () => {
    expect(displayDocument('12345678901', 'masked')).toBe('CPF 123.•••.•••-01');
    expect(displayDocument('12345678901', 'full')).toBe('CPF 123.456.789-01');
    expect(displayDocument('12345678901', 'none')).toBeNull();
    const { a } = await adminClient();
    const r = await a.call('PUT', '/api/admin/platform', {
      'legal.controllerName': 'Pessoa Controladora',
      'legal.controllerDocument': '123.456.789-01',
      'legal.contactEmail': 'contato@exemplo.com',
    });
    expect(r.status).toBe(200);
    const info = (await new TestClient('10.9.9.9').call('GET', '/api/public/info')).json.data;
    expect(info.controller).toMatchObject({ name: 'Pessoa Controladora', document: 'CPF 123.•••.•••-01' });
  });
});

describe('Teste do anti-robô (Turnstile)', () => {
  it('explica o que falta e valida o token na Cloudflare', async () => {
    const { a } = await adminClient();
    const { testCaptcha } = await import('../../server/services/platform-admin.js');
    expect((await testCaptcha(db, 'x'.repeat(20), null)).message).toMatch(/chave do site/);
    await a.call('PUT', '/api/admin/platform', { 'security.turnstileSiteKey': '0x4AAAAAAAteste' });
    expect((await testCaptcha(db, 'x'.repeat(20), null)).message).toMatch(/chave secreta/);
    await a.call('PUT', '/api/admin/secrets/TURNSTILE_SECRET_KEY', { value: '0x4AAAAAAAsegredo-de-teste' });
    const cf = (ok: boolean, codes: string[] = []) =>
      (async () =>
        new Response(
          JSON.stringify({ success: ok, 'error-codes': codes, hostname: 'concursolegacy.vercel.app' }),
        )) as unknown as typeof fetch;
    expect(await testCaptcha(db, 'x'.repeat(20), null, cf(true))).toMatchObject({
      ok: true,
      detail: 'Domínio validado: concursolegacy.vercel.app',
    });
    expect(
      (await testCaptcha(db, 'x'.repeat(20), null, cf(false, ['invalid-input-secret']))).message,
    ).toMatch(/Secret Key/);
  });
});

describe('Reportar erro e Revisor', () => {
  it('confirma erro de gabarito, suspende a questão e o admin reativa', async () => {
    const c = new TestClient('10.4.0.1');
    const userId = (await signupUser(c, 'relato@exemplo.com')).json.data.user.id as string;
    await grantGeminiKey(userId);
    const { adm } = await withSyllabus(c, userId);
    const fake = fakeGeminiAcademia();
    const course = await academia.structureSubject(db, userId, adm, fake);
    const lessonId = course.modules[0]!.lessons[0]!.id;
    await academia.generateLesson(db, userId, lessonId, fake);
    await academia.generateQuiz(db, userId, lessonId, fake);
    const qs = await db.select().from(questions).where(eq(questions.lessonId, lessonId));

    const ok = await reports.createReport(
      db,
      userId,
      {
        targetType: 'question',
        targetId: qs[0]!.id,
        category: 'gabarito',
        message: 'Acho que está certo, só confirmando.',
      },
      fake,
    );
    expect(ok.status).toBe('rejected');
    const bad = await reports.createReport(
      db,
      userId,
      {
        targetType: 'question',
        targetId: qs[1]!.id,
        category: 'gabarito',
        message: 'O gabarito errado: deveria ser A.',
      },
      fake,
    );
    expect(bad.status).toBe('confirmed');
    expect(bad.review?.verdict).toBe('incorreta');
    const after = await db.select().from(questions).where(eq(questions.id, qs[1]!.id));
    expect(after[0]!.status).toBe('suspended');
    const att = await arena.startLessonAttempt(db, userId, lessonId);
    expect(att.questions.map((q) => q.id)).not.toContain(qs[1]!.id);

    // Aula reportada vai para a fila; IDOR bloqueado.
    const lr = await c.call('POST', '/api/reports', {
      targetType: 'lesson',
      targetId: lessonId,
      category: 'video',
      message: 'O vídeo não abre no celular.',
    });
    expect(lr.json.data.status).toBe('open');
    const other = new TestClient('10.4.0.2');
    await signupUser(other, 'outro@exemplo.com');
    expect(
      (
        await other.call('POST', '/api/reports', {
          targetType: 'lesson',
          targetId: lessonId,
          category: 'outro',
          message: 'tentando acessar aula alheia',
        })
      ).status,
    ).toBe(404);

    const { a } = await adminClient();
    const list = (await a.call('GET', '/api/admin/reports?status=confirmed')).json.data;
    expect(list).toHaveLength(1);
    expect(list[0].questionStatus).toBe('suspended');
    const fixed = await a.call('POST', `/api/admin/reports/${bad.id}`, {
      action: 'set_answer',
      correctIndex: 0,
    });
    expect(fixed.json.data.status).toBe('resolved');
    expect((await db.select().from(questions).where(eq(questions.id, qs[1]!.id)))[0]).toMatchObject({
      status: 'active',
      correctIndex: 0,
    });
  });
});

describe('Plano de estudos versionado', () => {
  it('aprova, versiona, arquiva o anterior e avisa quando a disponibilidade muda', async () => {
    const c = new TestClient('10.5.0.1');
    const userId = (await signupUser(c, 'plano@exemplo.com')).json.data.user.id as string;
    await withSyllabus(c, userId);
    const empty = (await c.call('GET', '/api/plans')).json.data;
    expect(empty.proposal).toBeNull(); // sem disponibilidade
    await c.call('PUT', '/api/profile/availability', { minutesByWeekday: [0, 120, 120, 120, 120, 120, 60] });
    const p0 = (await c.call('GET', '/api/plans?mode=edital')).json.data;
    expect(p0.active).toBeNull();
    expect(
      p0.proposal.subjects.reduce((s: number, x: { weeklyMinutes: number }) => s + x.weeklyMinutes, 0),
    ).toBeLessThanOrEqual(660);
    expect(p0.proposal.subjects[0].reasons[0]).toMatch(/questão/);
    const v1 = (await c.call('POST', '/api/plans/approve', { mode: 'edital' })).json.data;
    expect(v1.active).toMatchObject({ version: 1, mode: 'edital', status: 'active' });
    const v2 = (await c.call('POST', '/api/plans/approve', { mode: 'adaptativo', note: 'Após simulado' }))
      .json.data;
    expect(v2.active).toMatchObject({ version: 2, mode: 'adaptativo' });
    expect(v2.history.map((h: { status: string }) => h.status)).toEqual(['active', 'archived']);
    await c.call('PUT', '/api/profile/availability', { minutesByWeekday: [0, 60, 60, 60, 60, 60, 0] });
    expect((await c.call('GET', '/api/plans')).json.data.stale).toMatchObject({ availabilityChanged: true });
    // Meu Dia usa o plano aprovado sem ultrapassar a disponibilidade atual.
    const today = (await c.call('GET', '/api/today')).json.data;
    expect(today.agenda.reduce((s: number, b: { minutes: number }) => s + b.minutes, 0)).toBeLessThanOrEqual(
      60,
    );
  });
});

describe('Questões oficiais importadas da prova', () => {
  it('importa só as que têm gabarito oficial, com origem e prova de referência', async () => {
    expect([...parseAnswerKey('1-A 2-C 3-E 4-B 5-X').entries()]).toEqual([
      [1, 'A'],
      [2, 'C'],
      [3, 'E'],
      [4, 'B'],
      [5, 'X'],
    ]);
    expect(parseAnswerKey('ACE').get(3)).toBe('E');
    const c = new TestClient('10.6.0.1');
    const userId = (await signupUser(c, 'oficial@exemplo.com')).json.data.user.id as string;
    await grantGeminiKey(userId);
    const { adm } = await withSyllabus(c, userId);
    const PDF = new Uint8Array(Buffer.from('%PDF-1.7\n' + 'prova '.repeat(400) + '\n%%EOF'));
    const up = await c.call('POST', '/api/provas', {
      fileName: 'prova.pdf',
      sizeBytes: PDF.byteLength,
      sha256: createHash('sha256').update(PDF).digest('hex'),
    });
    await provas.putExamChunk(db, userId, up.json.data.id, 0, PDF);
    await provas.finalizeExam(db, userId, up.json.data.id);
    const e = await provas.analyzeExam(db, userId, up.json.data.id, fakeGeminiAcademia(), {
      importQuestions: true,
      answerKey: '1-B 2-X 3-E 4-A 5-A 6-C',
    });
    expect(e.status).toBe('analyzed');
    const qs = await db.select().from(questions).where(eq(questions.subjectId, adm));
    // 1 (B) entra; 2 anulada no gabarito; 3 Certo/Errado "E" → Errado; 4 imagem; 5 anulada; 6 fora do edital.
    expect(qs.map((q) => [q.origin, q.correctIndex])).toEqual([
      ['oficial', 1],
      ['oficial', 1],
    ]);
    expect(qs[0]!.sourceLabel).toMatch(/Cebraspe/);
    const row = (await provas.listExams(db, userId))[0]!;
    expect(row).toMatchObject({ importedCount: 2 });
    expect(row.importNote).toMatch(/ignoradas/);
    // As oficiais entram nos treinos da disciplina.
    const t = await arena.startPractice(db, userId, adm, 10);
    expect(t.questions.every((q) => q.origin === 'oficial' && q.sourceLabel)).toBe(true);
  });
});

describe('Retenção, cron e monitoramento', () => {
  it('apaga PDFs antigos, protege o cron e agrupa erros com alerta único', async () => {
    const { a, id } = await adminClient();
    const cr = await a.call('POST', '/api/contests', { agency: 'Órgão X', positionName: 'Cargo Y' });
    const pid = cr.json.data.positionId as string;
    const eid = newId();
    const old = new Date(Date.now() - 200 * 86400_000).toISOString();
    await db.insert(editais).values({
      id: eid,
      ownerId: id,
      positionId: pid,
      source: 'upload',
      fileName: 'e.pdf',
      sizeBytes: 10,
      sha256: 'x',
      totalChunks: 1,
      status: 'approved',
      isCurrent: true,
      updatedAt: old,
    });
    await db.insert(editalChunks).values({ editalId: eid, idx: 0, data: Buffer.from('pdf'), bytes: 3 });
    const r = (await a.call('POST', '/api/admin/cleanup')).json.data;
    expect(r.editalPdfsPurged).toBe(1);
    expect(await db.select().from(editalChunks)).toHaveLength(0);
    expect((await db.select().from(editais))[0]!.pdfPurgedAt).not.toBeNull();
    expect((await runDailyCleanup(db)).editalPdfsPurged).toBe(0);

    const anon = new TestClient('10.7.0.1');
    expect((await anon.call('GET', '/api/cron/daily')).status).toBe(401);
    process.env.CRON_SECRET = 'segredo-do-cron-1234567890';
    expect(
      (
        await anon.call('GET', '/api/cron/daily', undefined, {
          authorization: 'Bearer segredo-do-cron-1234567890',
        })
      ).status,
    ).toBe(200);
    delete process.env.CRON_SECRET;

    mails = [];
    await a.call('PUT', '/api/admin/platform', { 'legal.contactEmail': 'alertas@exemplo.com' });
    for (let i = 0; i < 3; i++)
      await recordError(db, {
        source: 'server',
        route: `GET /api/lessons/${newId()}`,
        code: 'TypeError',
        message: 'x is undefined for joao@exemplo.com',
      });
    const ev = await db.select().from(errorEvents);
    expect(ev).toHaveLength(1);
    expect(ev[0]!.count).toBe(3);
    expect(ev[0]!.route).toBe('GET /api/lessons/:id');
    expect(ev[0]!.message).not.toMatch(/joao/);
    expect(mails.filter((m) => m.subject.startsWith('Alerta'))).toHaveLength(1);
    expect((await a.call('GET', '/api/admin/errors')).json.data).toHaveLength(1);
    void nowIso;
  });
});
