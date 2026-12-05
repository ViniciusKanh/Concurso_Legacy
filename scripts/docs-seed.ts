/**
 * Dados de DEMONSTRAÇÃO para a captura de telas da documentação (npm run docs:capture).
 * Só roda contra o banco descartável .data/docs.db — recusa qualquer outro banco (ex.: seu Turso).
 * Nenhuma chamada real à Gemini: a conversa do Oráculo usa uma resposta pré-escrita.
 */
import { rmSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { getDb } from '../server/db/client.js';
import { runMigrations } from '../server/db/migrate.js';
import { signup } from '../server/auth/service.js';
import { completeOnboarding, setAvailability, setAvatar, updateProfile } from '../server/services/profile.js';
import { createContest } from '../server/services/contests.js';
import { setUserRole } from '../server/services/admin.js';
import { setSetting } from '../server/services/settings.js';
import { setSecret } from '../server/services/secrets-store.js';
import { sendMessage } from '../server/services/oracle.js';
import {
  approveEdital,
  createUpload,
  extractEdital,
  finalizeUpload,
  putChunk,
} from '../server/services/editais.js';
import { contestCreateSchema } from '../shared/schemas/contest.js';
import { DEMO } from '../tests/docs/demo.js';

const url = process.env.TURSO_DATABASE_URL ?? '';
if (url !== 'file:.data/docs.db') {
  console.error('docs-seed recusado: use apenas TURSO_DATABASE_URL=file:.data/docs.db.');
  process.exit(1);
}
mkdirSync('.data', { recursive: true });
for (const f of ['docs.db', 'docs.db-wal', 'docs.db-shm', 'docs.db-journal'])
  rmSync(`.data/${f}`, { force: true });

const db = getDb();
await runMigrations(db);
const { userId } = await signup(
  db,
  { name: DEMO.name, email: DEMO.email, password: DEMO.password, birthDate: '1995-03-14' },
  'http://localhost:5199',
);
await updateProfile(db, userId, {
  education: 'superior',
  experience: 'ja_estudei',
  interests: ['tribunais', 'controle'],
  goal: 'estabilidade',
  fullName: 'Ana Beatriz Legacy',
  bio: 'Cada estudo constrói meu legado.',
  city: 'Campinas',
  state: 'SP',
  occupation: 'Assistente administrativa',
  studyField: 'Administração Pública',
});
await setAvailability(db, userId, { minutesByWeekday: [0, 120, 120, 90, 120, 60, 180] });
await setAvatar(db, userId, {
  skin: 'media',
  hairStyle: 'longo',
  hairColor: 'ruivo',
  eyes: 'verde',
  outfit: 'mago',
  primary: 'ametista',
  secondary: 'ouro',
  cape: true,
  accessory: 'chapeu',
  item: 'cajado',
});
await completeOnboarding(db, userId);
const contest = await createContest(
  db,
  userId,
  contestCreateSchema.parse({
    agency: 'Tribunal Regional do Trabalho da 15ª Região',
    positionName: 'Analista Judiciário — Área Administrativa',
    level: 'superior',
    boardName: 'FCC',
    examDate: '2027-06-20',
  }),
);
await setUserRole(db, DEMO.email, 'admin');
await setSetting(db, 'gemini.model', 'gemini-2.5-flash', userId);
await setSecret(db, 'GEMINI_API_KEY', 'AIzaDEMONSTRACAO-nao-e-uma-chave-real', userId);

const reply = `## Anulação × Revogação

São formas de **extinção** do ato administrativo, mas com fundamentos diferentes:

- **Anulação:** retira o ato por **ilegalidade**. Pode ser feita pela Administração ou pelo Judiciário e, em regra, produz efeitos *ex tunc* (retroativos).
- **Revogação:** retira um ato **válido** por **conveniência e oportunidade**. Só a própria Administração revoga, com efeitos *ex nunc*.

> Dica: confira sempre a Súmula 473 do STF e a Lei 9.784/1999 no texto oficial.`;
const fake = (async () =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: reply }] }, finishReason: 'STOP' }],
      usageMetadata: { promptTokenCount: 320, candidatesTokenCount: 140 },
      modelVersion: 'gemini-2.5-flash',
    }),
  )) as unknown as typeof fetch;
await sendMessage(
  db,
  userId,
  { content: 'Qual a diferença entre anulação e revogação do ato administrativo?' },
  fake,
);
// Edital fictício de demonstração passando pelo fluxo real (upload → leitura simulada → conferência → aprovação).
const { extraction } = await import('../tests/fixtures/demo-edital.js');
const fakeEscriba = (async (input: unknown) => {
  const url = String(input);
  if (url.endsWith('/upload/v1beta/files'))
    return new Response('{}', { headers: { 'x-goog-upload-url': 'https://upload.example/demo' } });
  if (url.startsWith('https://upload.example/'))
    return new Response(
      JSON.stringify({
        file: {
          name: 'files/demo1',
          uri: 'https://g/files/demo1',
          mimeType: 'application/pdf',
          state: 'ACTIVE',
        },
      }),
    );
  if (url.includes(':generateContent'))
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] }, finishReason: 'STOP' }],
        modelVersion: 'gemini-2.5-flash',
      }),
    );
  return new Response('{}');
}) as unknown as typeof fetch;
const pdf = new Uint8Array(
  Buffer.from('%PDF-1.7\n% edital fictício de demonstração\n' + 'x'.repeat(4000) + '\n%%EOF'),
);
const sha = createHash('sha256').update(pdf).digest('hex');
for (const [name, approve] of [
  ['edital-trt15-2027.pdf', true],
  ['edital-trt15-retificacao.pdf', false],
] as const) {
  const up = await createUpload(db, userId, {
    positionId: contest.positionId,
    fileName: name,
    sizeBytes: pdf.byteLength,
    sha256: sha,
    isCurrent: true,
  });
  await putChunk(db, userId, up.id, 0, pdf);
  await finalizeUpload(db, userId, up.id);
  await extractEdital(db, userId, up.id, fakeEscriba);
  if (approve) await approveEdital(db, userId, up.id, { positionIndex: 0, applyToContest: true });
}
// ---------- Academia, Arena e Revisões (IA simulada com conteúdo verificado) ----------
const { fakeGeminiAcademia } = await import('../tests/fixtures/demo-ai.js');
const academia = await import('../server/services/academia.js');
const arena = await import('../server/services/arena.js');
const reviews = await import('../server/services/reviews.js');
const rewards = await import('../server/services/rewards.js');
const { questions: qTable } = await import('../server/db/schema.js');
const { eq: eqOp } = await import('drizzle-orm');
const ai = fakeGeminiAcademia();
const cat = await academia.getAcademia(db, userId);
const ids: Record<string, string> = {};
for (const [i, sub] of cat.subjects.entries()) {
  if (i >= cat.subjects.length - 1) break; // deixa uma disciplina por estruturar (estado real da Forja)
  await academia.structureSubject(db, userId, sub.id, ai);
}
const adm = cat.subjects.find((x) => /administrativo/i.test(x.name)) ?? cat.subjects[0]!;
const course = await academia.getSubjectCourse(db, userId, adm.id);
const [l1, l2] = course.modules[0]!.lessons;
ids.subject = adm.id;
ids.lesson = l1!.id;
for (const l of [l1!, l2!]) {
  await academia.generateLesson(db, userId, l.id, ai);
  await academia.generateQuiz(db, userId, l.id, ai);
}
for (const st of [
  'introducao',
  'objetivos',
  'fundamentos',
  'exemplos',
  'videoaulas',
  'exercicios',
  'resumo',
] as const)
  await academia.recordStep(db, userId, l1!.id, st);
for (const st of ['introducao', 'objetivos', 'fundamentos'] as const)
  await academia.recordStep(db, userId, l2!.id, st);
// avaliação entregue: 8 de 10 corretas
const att = await arena.startLessonAttempt(db, userId, l1!.id);
for (const [k, q] of att.questions.entries()) {
  const row = (await db.select().from(qTable).where(eqOp(qTable.id, q.id)))[0]!;
  const choice = k === 2 || k === 6 ? (row.correctIndex + 1) % 5 : row.correctIndex;
  await arena.saveAnswer(db, userId, att.id, { questionId: q.id, chosenIndex: choice });
}
await arena.submitAttempt(db, userId, att.id);
ids.result = att.id;
// avaliação em andamento (para a tela da Arena)
const open = await arena.startLessonAttempt(db, userId, l2!.id);
for (const q of open.questions.slice(0, 3))
  await arena.saveAnswer(db, userId, open.id, { questionId: q.id, chosenIndex: 3 });
ids.attempt = open.id;
const deck = await reviews.getDeck(db, userId);
for (const c of deck.due.slice(0, 3)) await reviews.gradeCard(db, userId, c.id, 'good');
await rewards.claimMission(db, userId, 'aula_do_dia');
// ---------- Provas anteriores analisadas (Mapa de Incidência) ----------
const provas = await import('../server/services/provas.js');
for (let i = 0; i < 4; i++) {
  const pdf = new Uint8Array(
    Buffer.from(`%PDF-1.7\ncaderno de prova ${i} ` + 'questão '.repeat(400) + '\n%%EOF'),
  );
  const e = await provas.createExamUpload(db, userId, {
    fileName: `prova-${2021 + i}.pdf`,
    sizeBytes: pdf.byteLength,
    sha256: createHash('sha256').update(pdf).digest('hex'),
  });
  await provas.putExamChunk(db, userId, e.id, 0, pdf);
  await provas.finalizeExam(db, userId, e.id);
  await provas.analyzeExam(db, userId, e.id, ai);
}
// ---------- v0.4: plano aprovado/versionado, relato com Revisor e painel da plataforma ----------
const plans = await import('../server/services/plans.js');
await plans.approvePlan(db, userId, { mode: 'edital' });
await plans.approvePlan(db, userId, { mode: 'adaptativo', note: 'Após a primeira avaliação' });
const reportsSvc = await import('../server/services/reports.js');
const reported = (await db.select().from(qTable).where(eqOp(qTable.lessonId, l2!.id)))[0]!;
await reportsSvc.createReport(
  db,
  userId,
  {
    targetType: 'question',
    targetId: reported.id,
    category: 'gabarito',
    message: 'Acho que o gabarito errado: a alternativa correta seria outra.',
  },
  ai,
);
await reportsSvc.createReport(db, userId, {
  targetType: 'lesson',
  targetId: l1!.id,
  category: 'desatualizado',
  message: 'O exemplo cita a Lei 8.666; a regra atual é a Lei 14.133/2021.',
});

// Central de Atendimento: um estudante e uma segunda atendente abrem/atendem chamados reais pelo serviço.
const support = await import('../server/services/support.js');
const { supportTickets: stTable } = await import('../server/db/schema.js');
const aluno = await signup(
  db,
  {
    name: 'Bruno Estudante',
    email: 'estudante@exemplo.com.br',
    password: DEMO.password,
    birthDate: '1995-05-20',
  },
  'http://localhost',
);
const atendente = await signup(
  db,
  {
    name: 'Carla Atendimento',
    email: 'equipe@exemplo.com.br',
    password: DEMO.password,
    birthDate: '1990-01-10',
  },
  'http://localhost',
);
await setUserRole(db, 'equipe@exemplo.com.br', 'admin');
const origin = 'http://localhost:5199';
const mk = async (
  uid: string,
  subject: string,
  category: 'aulas' | 'plano' | 'edital' | 'conta' | 'bug' | 'outro',
  priority: 'alta' | 'media' | 'baixa',
  message: string,
  hoursAgo: number,
) => {
  const t = await support.createTicket(db, uid, { subject, category, priority, message }, origin);
  const at = new Date(Date.now() - hoursAgo * 3600_000).toISOString();
  await db.update(stTable).set({ createdAt: at, lastActivityAt: at }).where(eqOp(stTable.id, t.id));
  return t.id;
};
const t1 = await mk(
  userId,
  'Erro ao gerar aula do módulo 3',
  'aulas',
  'alta',
  'A geração parou na etapa de exemplos.',
  2,
);
const t2 = await mk(
  userId,
  'Dúvida sobre o plano de estudos',
  'plano',
  'media',
  'Como redistribuo as horas do sábado?',
  26,
);
await mk(
  userId,
  'Importação de edital com retificação',
  'edital',
  'alta',
  'Como envio a retificação como nova versão?',
  3,
);
const t4 = await mk(
  userId,
  'Alterar disponibilidade semanal',
  'plano',
  'baixa',
  'Quero estudar menos às sextas.',
  50,
);
const b1 = await mk(
  aluno.userId,
  'Não recebi o e-mail de confirmação',
  'conta',
  'media',
  'Já olhei o spam.',
  70,
);
const b2 = await mk(
  aluno.userId,
  'Questão com gabarito estranho',
  'aulas',
  'media',
  'A alternativa C parece correta.',
  30,
);
await mk(
  aluno.userId,
  'Sugestão: modo escuro no PDF',
  'outro',
  'baixa',
  'Seria ótimo ler o edital no escuro.',
  5,
);
await mk(
  aluno.userId,
  'Tela travou na Arena',
  'bug',
  'alta',
  'Ao entregar a avaliação a tela ficou parada.',
  9,
);
await support.staffReply(
  db,
  atendente.userId,
  t2,
  {
    body: 'Ajuste a disponibilidade em Meu Herói e gere nova versão do plano.',
    internal: false,
    status: 'aguardando_usuario',
  },
  origin,
);
await support.staffReply(
  db,
  atendente.userId,
  t4,
  { body: 'Feito pelo Planejador: nova versão aprovada.', internal: false, status: 'resolvido' },
  origin,
);
await support.rateTicket(db, userId, t4, { rating: 5, comment: 'Rápido e claro.' });
await support.staffReply(
  db,
  userId,
  b1,
  { body: 'Reenviei o link; confira em alguns minutos.', internal: false, status: 'resolvido' },
  origin,
);
await support.rateTicket(db, aluno.userId, b1, { rating: 4 });
await support.staffUpdate(db, atendente.userId, b2, {
  assigneeId: atendente.userId,
  status: 'em_atendimento',
});
await support.staffUpdate(db, userId, t1, { assigneeId: userId });
const platform = await import('../server/services/platform.js');
await platform.updatePlatformSettings(db, userId, {
  'legal.controllerName': 'Responsável de Demonstração',
  'legal.controllerDocument': '00000000191',
  'legal.contactEmail': 'contato@exemplo.com.br',
  'legal.city': 'São Paulo/SP',
  'ai.globalDailyLimit': '3000',
  'ai.userDailyLimit': '150',
});
// Segundo concurso (D023): mesmo programa de demonstração, para o seletor de concurso e o reaproveitamento.
const contest2 = await createContest(
  db,
  userId,
  contestCreateSchema.parse({
    agency: 'Tribunal Regional Eleitoral de São Paulo',
    positionName: 'Analista Judiciário — Área Administrativa',
    level: 'superior',
    boardName: 'FCC',
    examDate: '2027-09-12',
    makePrimary: false,
  }),
);
{
  const up = await createUpload(db, userId, {
    positionId: contest2.positionId,
    fileName: 'edital-tre-sp-2027.pdf',
    sizeBytes: pdf.byteLength,
    sha256: sha,
    isCurrent: true,
  });
  await putChunk(db, userId, up.id, 0, pdf);
  await finalizeUpload(db, userId, up.id);
  await extractEdital(db, userId, up.id, fakeEscriba);
  await approveEdital(db, userId, up.id, { positionIndex: 0, applyToContest: false });
}
ids.contest2 = contest2.positionId;
const { writeFileSync } = await import('node:fs');
writeFileSync('.data/docs-ids.json', JSON.stringify(ids, null, 2));
console.info('[docs-seed] dados de demonstração prontos em .data/docs.db');
process.exit(0);
