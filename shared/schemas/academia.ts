import { z } from 'zod';
import { idSchema } from './common.js';

/** Texto curto normalizado e truncado (tolerante: valores inválidos viram ''). */
const txt = (max: number) =>
  z
    .string()
    .transform((s) =>
      s
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, max),
    )
    .catch('');
const list = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z
    .array(item)
    .catch([])
    .transform((a) => a.slice(0, max));

// ---------------- Pedagogo: estrutura do curso de uma disciplina ----------------
export const PLAN_KINDS = ['introducao', 'teoria', 'exemplos', 'video', 'exercicios', 'avaliacao'] as const;
export const planItemSchema = z.object({
  kind: z.enum(PLAN_KINDS).catch('teoria'),
  title: txt(120),
  description: txt(300),
  minutes: z.coerce.number().int().min(1).max(120).catch(10),
});
export const structureSchema = z.object({
  modules: list(
    z.object({
      title: txt(140),
      summary: txt(400),
      lessons: list(
        z.object({
          title: txt(160),
          topics: list(z.coerce.number().int().min(1).max(500), 20),
          objectives: list(txt(240), 6),
          prerequisites: list(txt(160), 5),
          durationMin: z.coerce.number().int().min(15).max(180).catch(50),
          plan: list(planItemSchema, 8),
        }),
        10,
      ),
    }),
    10,
  ),
});
export type CourseStructure = z.output<typeof structureSchema>;
export type PlanItem = z.output<typeof planItemSchema>;

// ---------------- Estúdio da aula (estilo caderno de estudos) ----------------
const mindLeaf = z.object({ label: txt(80) });
const mindChild = z.object({ label: txt(80), children: list(mindLeaf, 5).optional().catch([]) });
const mindBranch = z.object({ label: txt(80), children: list(mindChild, 6).optional().catch([]) });
/** Mapa mental em até 3 níveis abaixo da raiz (raiz → ramos → sub-ramos → folhas). */
export const mindMapSchema = z
  .object({ root: txt(80), branches: list(mindBranch, 7) })
  .nullable()
  .catch(null)
  .transform((m) => (m && m.root && m.branches.filter((b) => b.label).length >= 2 ? m : null));
export const INFO_KINDS = ['conceito', 'etapa', 'numero', 'alerta', 'comparacao', 'dica'] as const;
/** Infográfico: blocos visuais curtos. "value" só para números presentes na norma/regra (prazos, quóruns). */
export const infographicSchema = z
  .object({
    title: txt(120),
    headline: txt(240),
    blocks: list(
      z.object({
        kind: z.enum(INFO_KINDS).catch('conceito'),
        title: txt(80),
        text: txt(260),
        value: txt(24).optional().catch(''),
      }),
      10,
    ).transform((a) => a.filter((b) => b.title && b.text)),
  })
  .nullable()
  .catch(null)
  .transform((g) => (g && g.blocks.length >= 3 ? g : null));
export const studioFields = {
  /** Pergunta-desafio inicial que ativa o conhecimento prévio. */
  hook: txt(500).optional().catch(''),
  mnemonics: list(z.object({ name: txt(80), text: txt(400) }), 5)
    .optional()
    .catch([])
    .transform((a) => (a ?? []).filter((m) => m.name && m.text)),
  /** Técnica Feynman: explicar com as próprias palavras e comparar com uma resposta-modelo. */
  feynman: z
    .object({ prompt: txt(400), modelAnswer: txt(1200) })
    .nullable()
    .optional()
    .catch(null)
    .transform((f) => (f && f.prompt && f.modelAnswer ? f : null)),
  /** Conexões com outros tópicos (intercalação e transferência). */
  connections: list(z.object({ topic: txt(120), note: txt(300) }), 5)
    .optional()
    .catch([])
    .transform((a) => (a ?? []).filter((c) => c.topic)),
  mindMap: mindMapSchema.optional().transform((m) => m ?? null),
  infographic: infographicSchema.optional().transform((g) => g ?? null),
};
/** Saída do gerador de Estúdio para aulas já escritas (sem reescrever a teoria). */
export const studioSchema = z.object({
  ...studioFields,
  checkpoints: list(
    z.object({
      section: z.coerce.number().int().min(1).max(10).catch(0),
      question: txt(400),
      answer: txt(600),
    }),
    10,
  )
    .optional()
    .catch([])
    .transform((a) => (a ?? []).filter((c) => c.section && c.question && c.answer)),
});
export type LessonStudio = z.output<typeof studioSchema>;

// ---------------- Professor: conteúdo completo da aula ----------------
export const lessonContentSchema = z.object({
  intro: txt(900),
  context: txt(3000),
  sections: list(
    z.object({
      heading: txt(140),
      body: txt(6000),
      // Prática de recuperação ao fim da seção ("pare e responda").
      checkpoint: z
        .object({ question: txt(400), answer: txt(600) })
        .nullable()
        .catch(null)
        .optional()
        .transform((c) => (c && c.question && c.answer ? c : null)),
    }),
    10,
  ).transform((a) => a.filter((s) => s.heading && s.body)),
  definition: z
    .object({ term: txt(140), text: txt(800), source: txt(200) })
    .nullable()
    .catch(null),
  keyPoints: list(txt(300), 10).transform((a) => a.filter(Boolean)),
  diagram: z
    .object({
      title: txt(120),
      items: list(z.object({ label: txt(40), description: txt(240) }), 6),
    })
    .nullable()
    .catch(null),
  examples: list(z.object({ title: txt(160), body: txt(2000) }), 6).transform((a) => a.filter((x) => x.body)),
  counterexamples: list(z.object({ title: txt(160), body: txt(1500) }), 4).transform((a) =>
    a.filter((x) => x.body),
  ),
  comparison: z
    .object({
      title: txt(140),
      headers: list(txt(80), 5),
      rows: list(list(txt(300), 5), 10),
    })
    .nullable()
    .catch(null),
  guided: list(z.object({ question: txt(800), steps: list(txt(500), 6), answer: txt(800) }), 5).transform(
    (a) => a.filter((g) => g.question && g.answer),
  ),
  mistakes: list(txt(400), 8).transform((a) => a.filter(Boolean)),
  examImportance: txt(600),
  summary: list(txt(400), 12).transform((a) => a.filter(Boolean)),
  flashcards: list(z.object({ front: txt(300), back: txt(600) }), 14).transform((a) =>
    a.filter((f) => f.front && f.back),
  ),
  references: list(z.object({ title: txt(200), detail: txt(300) }), 8).transform((a) =>
    a.filter((r) => r.title),
  ),
  videoQuery: txt(120),
  // ---- Professor v3 / Estúdio (opcionais: aulas antigas continuam válidas) ----
  ...studioFields,
});
export type LessonContent = z.output<typeof lessonContentSchema>;
export type MindMapNode = { label: string; children: MindMapNode[] };

// ---------------- Examinador: questões de múltipla escolha ----------------
export const generatedQuestionSchema = z.object({
  stem: txt(2000),
  options: list(txt(600), 5),
  correct: z.coerce.number().int().min(0).max(4).catch(-1),
  explanation: txt(1500),
  distractors: list(txt(500), 5),
  tip: txt(400),
  difficulty: z.enum(['facil', 'media', 'dificil']).catch('media'),
  topic: txt(200),
});
export const quizSchema = z.object({ questions: list(generatedQuestionSchema, 20) });

// ---------------- Explorador: inteligência da banca ----------------
export const boardReportSchema = z.object({
  fullName: txt(200),
  examFormat: txt(300),
  styleBullets: list(txt(300), 8).transform((a) => a.filter(Boolean)),
  recurringTopics: list(z.object({ topic: txt(160), note: txt(300) }), 10).transform((a) =>
    a.filter((t) => t.topic),
  ),
  pastExams: list(
    z.object({
      agency: txt(200),
      position: txt(200),
      year: z.coerce.number().int().min(1990).max(2100).nullable().catch(null),
      url: txt(500),
    }),
    20,
  ),
  strategy: txt(1200),
  limitations: txt(600),
});
export type BoardReport = z.output<typeof boardReportSchema>;

// ---------------- Entradas da API ----------------
export const LESSON_STEPS = [
  'introducao',
  'objetivos',
  'fundamentos',
  'exemplos',
  'videoaulas',
  'exercicios',
  'resumo',
  'avaliacao',
] as const;
export type LessonStep = (typeof LESSON_STEPS)[number];

export const stepSchema = z.object({ step: z.enum(LESSON_STEPS) });
export const answerSchema = z.object({
  questionId: idSchema,
  chosenIndex: z.number().int().min(0).max(4).nullable(),
  flagged: z.boolean().optional(),
});
export const practiceSchema = z.object({
  subjectId: idSchema,
  count: z.number().int().min(5).max(30).default(10),
});
export const generatePracticeSchema = z.object({ subjectId: idSchema });
export const simuladoSchema = z.object({
  total: z.number().int().min(10).max(120),
  minutes: z.number().int().min(10).max(360),
  penalty: z.boolean(),
  subjectIds: z.array(idSchema).max(60).optional(),
});
export const reviewGradeSchema = z.object({ grade: z.enum(['again', 'hard', 'good', 'easy']) });
export const missionClaimSchema = z.object({ code: z.string().regex(/^[a-z_]{2,40}$/) });
export const lessonAskSchema = z.object({ content: z.string().trim().min(2).max(1200) });

export const LESSON_LEVELS = ['basico', 'intermediario', 'avancado'] as const;
export type LessonLevel = (typeof LESSON_LEVELS)[number];
export const LEVEL_LABEL: Record<LessonLevel, string> = {
  basico: 'Básico',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};
export const generateLessonSchema = z.object({ level: z.enum(LESSON_LEVELS).optional() }).default({});
