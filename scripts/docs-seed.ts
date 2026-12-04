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
  { name: DEMO.name, email: DEMO.email, password: DEMO.password },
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
const topics = (xs: string[], page: number) => xs.map((label) => ({ label, page }));
const extraction = {
  schemaVersion: '1',
  agency: {
    value: 'Tribunal Regional do Trabalho da 15ª Região',
    page: 1,
    excerpt: 'TRIBUNAL REGIONAL DO TRABALHO DA 15ª REGIÃO',
  },
  board: { value: 'FCC', page: 1, excerpt: 'Fundação Carlos Chagas' },
  editalNumber: { value: '01/2027', page: 1, excerpt: 'EDITAL Nº 01/2027' },
  year: { value: 2027, page: 1, excerpt: null },
  publicationDate: { value: '2027-02-10', page: 1, excerpt: null },
  registrationStart: { value: '2027-03-01', page: 4, excerpt: 'de 01/03/2027' },
  registrationEnd: { value: '2027-03-31', page: 4, excerpt: 'a 31/03/2027' },
  examDate: { value: '2027-06-20', page: 6, excerpt: 'provas objetivas em 20/06/2027' },
  positions: [
    {
      name: 'Analista Judiciário — Área Administrativa',
      level: 'superior',
      vacancies: '8 + cadastro reserva',
      salary: 'R$ 13.994,78',
      requirements: 'Diploma de nível superior em qualquer área',
      page: 2,
      examDate: { value: null, page: null, excerpt: null },
      subjects: [
        {
          name: 'Língua Portuguesa',
          page: 31,
          weight: 1,
          questions: 15,
          topics: topics(
            [
              'Compreensão e interpretação de textos',
              'Tipologia textual',
              'Ortografia oficial',
              'Acentuação gráfica',
              'Emprego das classes de palavras',
              'Crase',
              'Sintaxe da oração e do período',
              'Pontuação',
              'Concordância nominal e verbal',
              'Regência nominal e verbal',
              'Colocação pronominal',
              'Redação oficial',
            ],
            31,
          ),
        },
        {
          name: 'Direito Administrativo',
          page: 32,
          weight: 2,
          questions: 15,
          topics: topics(
            [
              'Princípios da Administração Pública',
              'Organização administrativa',
              'Atos administrativos',
              'Poderes administrativos',
              'Agentes públicos',
              'Licitações e contratos (Lei 14.133/2021)',
              'Controle da Administração',
              'Responsabilidade civil do Estado',
              'Processo administrativo (Lei 9.784/1999)',
              'Improbidade administrativa',
            ],
            32,
          ),
        },
        {
          name: 'Direito Constitucional',
          page: 32,
          weight: 1,
          questions: 10,
          topics: topics(
            [
              'Princípios fundamentais',
              'Direitos e garantias fundamentais',
              'Organização do Estado',
              'Poder Judiciário',
              'Administração Pública na Constituição',
              'Funções essenciais à Justiça',
            ],
            32,
          ),
        },
        {
          name: 'Noções de Direito do Trabalho',
          page: 33,
          weight: 1,
          questions: 10,
          topics: topics(
            [
              'Princípios do Direito do Trabalho',
              'Contrato individual de trabalho',
              'Jornada de trabalho',
              'Férias',
              'Remuneração e salário',
            ],
            33,
          ),
        },
        {
          name: 'Raciocínio Lógico-Matemático',
          page: 33,
          weight: 1,
          questions: 5,
          topics: topics(
            [
              'Estruturas lógicas',
              'Lógica de argumentação',
              'Problemas aritméticos',
              'Porcentagem e proporção',
            ],
            33,
          ),
        },
        {
          name: 'Noções de Informática',
          page: 34,
          weight: 1,
          questions: 5,
          topics: topics(
            [
              'Sistemas operacionais',
              'Editores de texto e planilhas',
              'Internet e correio eletrônico',
              'Segurança da informação',
            ],
            34,
          ),
        },
      ],
    },
    {
      name: 'Técnico Judiciário — Área Administrativa',
      level: 'medio',
      vacancies: '20 + CR',
      salary: 'R$ 8.529,67',
      requirements: 'Ensino médio completo',
      page: 2,
      examDate: { value: null, page: null, excerpt: null },
      subjects: [],
    },
  ],
  rules: [
    { label: 'Prova objetiva', value: '60 questões de múltipla escolha, 5 alternativas', page: 6 },
    { label: 'Nota mínima', value: '60% no total e ao menos 1 acerto por disciplina', page: 7 },
    { label: 'Duração', value: '4 horas e 30 minutos, incluindo a discursiva', page: 6 },
  ],
  warnings: ['Data da prova é provável e pode ser alterada por retificação (item 7.2).'],
};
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
  const pdf = new Uint8Array(Buffer.from(`%PDF-1.7\ncaderno de prova ${i} ` + 'questão '.repeat(400) + '\n%%EOF'));
  const e = await provas.createExamUpload(db, userId, {
    fileName: `prova-${2021 + i}.pdf`,
    sizeBytes: pdf.byteLength,
    sha256: createHash('sha256').update(pdf).digest('hex'),
  });
  await provas.putExamChunk(db, userId, e.id, 0, pdf);
  await provas.finalizeExam(db, userId, e.id);
  await provas.analyzeExam(db, userId, e.id, ai);
}
const { writeFileSync } = await import('node:fs');
writeFileSync('.data/docs-ids.json', JSON.stringify(ids, null, 2));
console.info('[docs-seed] dados de demonstração prontos em .data/docs.db');
process.exit(0);
