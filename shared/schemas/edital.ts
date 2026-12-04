import { z } from 'zod';
import { idSchema } from './common.js';

/** Tamanho máximo do PDF e dos pedaços enviados (cada requisição fica abaixo do limite da Vercel). */
export const EDITAL_MAX_BYTES = 30 * 1024 * 1024;
export const EDITAL_CHUNK_BYTES = 2 * 1024 * 1024;

const page = z.coerce.number().int().min(1).max(5000).nullable().catch(null);
const shortText = (max: number) =>
  z
    .string()
    .transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, max))
    .nullable()
    .catch(null);
const civilDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const [y, m, d] = v.split('-').map(Number) as [number, number, number];
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  })
  .nullable()
  .catch(null);

/** Campo extraído: valor + página física do PDF + trecho literal que o comprova. */
const field = <T extends z.ZodTypeAny>(value: T) =>
  z
    .object({ value: value, page, excerpt: shortText(200) })
    .catch({ value: null, page: null, excerpt: null } as never);

export const topicSchema = z.object({
  label: z.string().transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, 300)),
  page,
});
export const subjectSchema = z.object({
  name: z.string().transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, 160)),
  page,
  weight: z.coerce.number().min(0).max(1000).nullable().catch(null),
  questions: z.coerce.number().int().min(0).max(1000).nullable().catch(null),
  topics: z
    .array(topicSchema)
    .catch([])
    .transform((t) => t.filter((x) => x.label.length > 0).slice(0, 150)),
});
export const positionSchema = z.object({
  name: z.string().transform((s) => s.replace(/\s+/g, ' ').trim().slice(0, 200)),
  level: z.enum(['medio', 'tecnico', 'superior']).nullable().catch(null),
  vacancies: shortText(120),
  salary: shortText(120),
  requirements: shortText(400),
  page,
  examDate: field(civilDate),
  subjects: z
    .array(subjectSchema)
    .catch([])
    .transform((s) => s.filter((x) => x.name.length > 0).slice(0, 60)),
});

export const extractionSchema = z.object({
  schemaVersion: z.literal('1').catch('1'),
  agency: field(shortText(200)),
  board: field(shortText(120)),
  editalNumber: field(shortText(80)),
  year: field(z.coerce.number().int().min(1950).max(2100).nullable().catch(null)),
  publicationDate: field(civilDate),
  registrationStart: field(civilDate),
  registrationEnd: field(civilDate),
  examDate: field(civilDate),
  positions: z
    .array(positionSchema)
    .catch([])
    .transform((p) => p.filter((x) => x.name.length > 0).slice(0, 80)),
  rules: z
    .array(z.object({ label: shortText(120), value: shortText(400), page }))
    .catch([])
    .transform((r) => r.filter((x) => x.label && x.value).slice(0, 40)),
  warnings: z
    .array(z.string().transform((s) => s.trim().slice(0, 300)))
    .catch([])
    .transform((w) => w.filter(Boolean).slice(0, 30)),
});
export type EditalExtraction = z.output<typeof extractionSchema>;
export type ExtractedPosition = EditalExtraction['positions'][number];

// ---------- entradas da API ----------
export const editalCreateSchema = z.object({
  positionId: idSchema,
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine((n) => /\.pdf$/i.test(n), 'Envie um arquivo .pdf.'),
  sizeBytes: z.number().int().min(100).max(EDITAL_MAX_BYTES, 'O PDF deve ter no máximo 30 MB.'),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  isCurrent: z.boolean({ error: 'Informe se o edital é vigente ou anterior.' }),
  positionHint: z.string().trim().max(160).nullable().optional(),
});

export const editalLinkSchema = z.object({
  positionId: idSchema,
  url: z
    .string()
    .trim()
    .max(2000)
    .url('Informe um link válido.')
    .refine((u) => u.startsWith('https://') || u.startsWith('http://'), 'Use um link http(s).'),
  isCurrent: z.boolean({ error: 'Informe se o edital é vigente ou anterior.' }),
  positionHint: z.string().trim().max(160).nullable().optional(),
});

export const editalApproveSchema = z.object({
  positionIndex: z.number().int().min(0).max(79),
  applyToContest: z.boolean().default(true),
});
