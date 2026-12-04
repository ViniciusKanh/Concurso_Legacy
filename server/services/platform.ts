/**
 * Configurações da plataforma editáveis no Painel Admin (lista fechada, com padrões).
 * Nenhum segredo aqui: senha de app do Gmail e chave do Turnstile ficam cifradas em app_secrets.
 * Dados do controlador (LGPD) também ficam no banco — nunca no código (o repositório é público).
 */
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { systemSettings } from '../db/schema.js';
import { nowIso } from '../security/crypto.js';
import { audit } from './audit.js';

export const PLATFORM_DEFAULTS = {
  'ai.enabled': 'true',
  /** Teto de chamadas à IA (Gemini) por dia em toda a plataforma; 0 = sem teto. */
  'ai.globalDailyLimit': '3000',
  /** Teto de chamadas à IA por usuário por dia; 0 = sem teto. */
  'ai.userDailyLimit': '150',
  /** Buscas no YouTube por dia com a chave da plataforma (cada busca custa 100 unidades de 10.000). */
  'ai.youtubeDailyLimit': '90',
  'site.maintenance': 'false',
  'site.maintenanceMessage': '',
  'site.announcement': '',
  'email.gmailUser': '',
  'email.fromName': 'Concurso Legacy',
  'legal.controllerName': '',
  'legal.controllerDocument': '',
  /** none | masked | full */
  'legal.showDocument': 'masked',
  'legal.contactEmail': '',
  'legal.city': '',
  'retention.editalPdfDays': '90',
  'security.turnstileSiteKey': '',
  /** Resultados dos testes do painel (gravados pelo servidor, não editáveis pelo formulário). */
  'status.emailTest': '',
  'status.captchaTest': '',
} as const;
export type PlatformKey = keyof typeof PLATFORM_DEFAULTS;
export type PlatformSettings = { [K in PlatformKey]: string };
const KEYS = Object.keys(PLATFORM_DEFAULTS) as PlatformKey[];
/** Valores que não vão para a auditoria (dados pessoais do controlador). */
const PRIVATE_KEYS = new Set<PlatformKey>(['legal.controllerDocument', 'legal.controllerName']);

const bool = z.enum(['true', 'false']);
const int = (max: number) => z.coerce.number().int().min(0).max(max).transform(String);
const text = (max: number) => z.string().trim().max(max);
const email = z.union([z.literal(''), z.string().trim().toLowerCase().email().max(200)]);

export const platformUpdateSchema = z
  .object({
    'ai.enabled': bool,
    'ai.globalDailyLimit': int(1_000_000),
    'ai.userDailyLimit': int(100_000),
    'ai.youtubeDailyLimit': int(100),
    'site.maintenance': bool,
    'site.maintenanceMessage': text(300),
    'site.announcement': text(300),
    'email.gmailUser': email,
    'email.fromName': text(60),
    'legal.controllerName': text(120),
    // CPF (11 dígitos) ou CNPJ (14 dígitos), só números.
    'legal.controllerDocument': z
      .string()
      .trim()
      .transform((v) => v.replace(/\D/g, ''))
      .refine(
        (v) => v === '' || v.length === 11 || v.length === 14,
        'Informe CPF (11) ou CNPJ (14 dígitos).',
      ),
    'legal.showDocument': z.enum(['none', 'masked', 'full']),
    'legal.contactEmail': email,
    'legal.city': text(80),
    'retention.editalPdfDays': z.coerce.number().int().min(7).max(3650).transform(String),
    'security.turnstileSiteKey': text(120),
  })
  .partial();
export type PlatformUpdate = z.infer<typeof platformUpdateSchema>;

// Cache curto por instância (cada requisição consulta o modo manutenção).
let cache: { at: number; db: Db; value: PlatformSettings } | null = null;
const CACHE_MS = 15_000;
export function clearPlatformCache() {
  cache = null;
}

export async function getPlatformSettings(db: Db): Promise<PlatformSettings> {
  if (cache && cache.db === db && Date.now() - cache.at < CACHE_MS) return { ...cache.value };
  const rows = await db
    .select({ key: systemSettings.key, value: systemSettings.value })
    .from(systemSettings)
    .where(inArray(systemSettings.key, KEYS));
  const out = { ...PLATFORM_DEFAULTS } as PlatformSettings;
  for (const r of rows) out[r.key as PlatformKey] = r.value;
  cache = { at: Date.now(), db, value: out };
  return { ...out };
}

export async function updatePlatformSettings(db: Db, actorId: string, input: PlatformUpdate) {
  const now = nowIso();
  clearPlatformCache();
  for (const [k, v] of Object.entries(input) as Array<[PlatformKey, string | undefined]>) {
    if (v === undefined) continue;
    await db
      .insert(systemSettings)
      .values({ key: k, value: v, updatedBy: actorId, updatedAt: now })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value: v, updatedBy: actorId, updatedAt: now },
      });
    await audit(db, {
      actorId,
      action: 'platform.updated',
      resourceType: 'system_setting',
      resourceId: k,
      metadata: PRIVATE_KEYS.has(k) ? {} : { value: v },
    });
  }
  clearPlatformCache();
  return getPlatformSettings(db);
}

export const num = (s: PlatformSettings, k: PlatformKey) => Number(s[k]) || 0;

export interface TestStatus {
  ok: boolean;
  at: string;
  message: string;
  detail?: string;
}
/** Grava o resultado de um teste do painel (sem auditoria de valores). */
export async function saveTestStatus(
  db: Db,
  key: 'status.emailTest' | 'status.captchaTest',
  st: TestStatus,
  actorId: string,
) {
  const value = JSON.stringify(st);
  await db
    .insert(systemSettings)
    .values({ key, value, updatedBy: actorId, updatedAt: st.at })
    .onConflictDoUpdate({ target: systemSettings.key, set: { value, updatedBy: actorId, updatedAt: st.at } });
  clearPlatformCache();
}

export { displayDocument } from '../../shared/domain/legal.js';
