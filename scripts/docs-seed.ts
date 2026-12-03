/**
 * Dados de DEMONSTRAÇÃO para a captura de telas da documentação (npm run docs:capture).
 * Só roda contra o banco descartável .data/docs.db — recusa qualquer outro banco (ex.: seu Turso).
 * Nenhuma chamada real à Gemini: a conversa do Oráculo usa uma resposta pré-escrita.
 */
import { rmSync, mkdirSync } from 'node:fs';
import { getDb } from '../server/db/client.js';
import { runMigrations } from '../server/db/migrate.js';
import { signup } from '../server/auth/service.js';
import { completeOnboarding, setAvailability, setAvatar, updateProfile } from '../server/services/profile.js';
import { createContest } from '../server/services/contests.js';
import { setUserRole } from '../server/services/admin.js';
import { setSetting } from '../server/services/settings.js';
import { setSecret } from '../server/services/secrets-store.js';
import { sendMessage } from '../server/services/oracle.js';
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
await createContest(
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
console.info('[docs-seed] dados de demonstração prontos em .data/docs.db');
process.exit(0);
