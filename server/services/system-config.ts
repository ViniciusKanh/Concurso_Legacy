import { sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { getEnv } from '../env.js';
import { validateYouTubeKey, YouTubeError } from '../research/youtube.js';
import { generate, GeminiError, listGenerativeModels, MODEL_ID_RE } from '../ai/gemini.js';

/**
 * Central de configuração do servidor (somente administradores).
 *
 * Segredos NÃO são gravados no banco nem editados pela interface (08_BANCO_DE_DADOS: "não armazenar
 * chaves de API em tabelas"). Eles vivem em variáveis de ambiente: `.env` local (npm run setup) e
 * Environment Variables da Vercel em preview/produção. Esta tela mostra apenas SE cada variável está
 * definida — nunca o valor — e permite testar as conexões.
 */
export type VarStatus = 'configured' | 'missing';
export interface ConfigVar {
  name: string;
  secret: boolean;
  required: boolean;
  status: VarStatus;
  /** Valor exibível apenas para variáveis não secretas (ex.: nome do modelo). */
  value?: string;
  hint: string;
}
export interface ConfigGroup {
  id: 'database' | 'security' | 'gemini' | 'youtube' | 'email';
  title: string;
  usedFrom: string;
  vars: ConfigVar[];
  testable: boolean;
  note?: string;
}
export interface SystemConfigDto {
  environment: 'development' | 'preview' | 'production' | 'test';
  databaseMode: 'local-libsql' | 'turso-remote';
  groups: ConfigGroup[];
}

function has(name: string): boolean {
  const v = process.env[name];
  return typeof v === 'string' && v.trim().length > 0;
}

function v(name: string, secret: boolean, required: boolean, hint: string): ConfigVar {
  const ok = has(name);
  return {
    name,
    secret,
    required,
    status: ok ? 'configured' : 'missing',
    hint,
    ...(!secret && ok ? { value: process.env[name]!.trim() } : {}),
  };
}

export function getSystemConfig(): SystemConfigDto {
  const env = getEnv();
  const environment = env.VERCEL_ENV ?? (env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV);
  return {
    environment,
    databaseMode: env.databaseUrl.startsWith('file:') ? 'local-libsql' : 'turso-remote',
    groups: [
      {
        id: 'database',
        title: 'Banco de dados (Turso)',
        usedFrom: 'v0.1',
        testable: true,
        note: 'Sem TURSO_DATABASE_URL, o desenvolvimento usa o banco local .data/dev.db. Preview e produção exigem Turso.',
        vars: [
          v(
            'TURSO_DATABASE_URL',
            true,
            env.isProductionLike,
            'URL do banco (libsql://…) — painel Turso › Database › Connect.',
          ),
          v(
            'TURSO_AUTH_TOKEN',
            true,
            env.isProductionLike,
            'Token do banco — `turso db tokens create <banco>`.',
          ),
        ],
      },
      {
        id: 'security',
        title: 'Segurança da sessão',
        usedFrom: 'v0.1',
        testable: false,
        vars: [
          v(
            'AUTH_SECRET',
            true,
            true,
            'Segredo aleatório (≥ 32 caracteres), diferente em cada ambiente. Trocar encerra todas as sessões.',
          ),
          v(
            'APP_ORIGIN',
            false,
            false,
            'Endereço público (ex.: https://concurso-legacy.vercel.app). Usado em links de e-mail e CSRF.',
          ),
        ],
      },
      {
        id: 'gemini',
        title: 'Inteligência artificial (Gemini API)',
        usedFrom: 'v0.1 (Oráculo)',
        testable: true,
        note: 'Usada pelo Oráculo e pelo Laboratório de APIs. A chave pode ser cadastrada abaixo (fica criptografada no banco) ou no .env/Vercel.',
        vars: [
          v(
            'GEMINI_API_KEY',
            true,
            false,
            'Chave criada no Google AI Studio (aistudio.google.com › Get API key).',
          ),
          v(
            'GEMINI_MODEL',
            false,
            false,
            'Opcional: modelo padrão. O modelo ativo escolhido abaixo (lista vinda da API) tem prioridade.',
          ),
        ],
      },
      {
        id: 'youtube',
        title: 'YouTube Data API',
        usedFrom: 'v0.5',
        testable: true,
        vars: [
          v('YOUTUBE_API_KEY', true, false, 'Chave do Google Cloud com a YouTube Data API v3 habilitada.'),
        ],
      },
      {
        id: 'email',
        title: 'E-mail transacional',
        usedFrom: 'pendente (D008)',
        testable: false,
        note: 'Provedor ainda não escolhido. Sem ele, recuperação de senha e verificação de e-mail não enviam mensagens fora do desenvolvimento local.',
        vars: [
          v(
            'AUTH_DEV_EMAIL_LOG',
            false,
            false,
            'Somente desenvolvimento local: mostra os links no terminal.',
          ),
        ],
      },
    ],
  };
}

export interface ConnectionTestResult {
  target: 'database' | 'gemini' | 'youtube';
  ok: boolean;
  message: string;
  latencyMs: number;
}

export async function testDatabase(db: Db): Promise<ConnectionTestResult> {
  const start = Date.now();
  try {
    await db.run(sql`select 1`);
    const mode = getEnv().databaseUrl.startsWith('file:') ? 'banco local (libSQL)' : 'Turso remoto';
    return {
      target: 'database',
      ok: true,
      message: `Conexão com ${mode} funcionando.`,
      latencyMs: Date.now() - start,
    };
  } catch {
    return {
      target: 'database',
      ok: false,
      message: 'Falha ao consultar o banco. Verifique a URL e o token.',
      latencyMs: Date.now() - start,
    };
  }
}

/**
 * Teste da Gemini em duas etapas, usando a própria API (chave sempre no cabeçalho):
 * - sem modelo escolhido: valida a chave listando os modelos da conta (não gera conteúdo);
 * - com modelo: faz uma geração mínima real, provando chave + modelo + cota.
 */
export async function testGemini(
  fetchImpl: typeof fetch = fetch,
  activeModel?: string | null,
  apiKey?: string | null,
): Promise<ConnectionTestResult> {
  const start = Date.now();
  const key = apiKey === undefined ? process.env.GEMINI_API_KEY?.trim() : apiKey;
  const model = (activeModel ?? process.env.GEMINI_MODEL?.trim() ?? '').replace(/^models\//, '') || null;
  if (!key) return { target: 'gemini', ok: false, message: 'Chave da Gemini não configurada.', latencyMs: 0 };
  if (model && !MODEL_ID_RE.test(model)) {
    return { target: 'gemini', ok: false, message: 'Identificador de modelo inválido.', latencyMs: 0 };
  }
  try {
    if (!model) {
      const models = await listGenerativeModels(key, fetchImpl);
      return {
        target: 'gemini',
        ok: true,
        message: `Chave válida: ${models.length} modelo(s) com geração disponível(is) na conta. Escolha o modelo ativo e teste de novo.`,
        latencyMs: Date.now() - start,
      };
    }
    const r = await generate(
      key,
      model,
      {
        turns: [{ role: 'user', text: 'Responda apenas com a palavra OK.' }],
        maxOutputTokens: 64,
        temperature: 0,
        timeoutMs: 20_000,
        retries: 1,
      },
      fetchImpl,
    );
    return {
      target: 'gemini',
      ok: true,
      message: `Conexão completa: o modelo ${r.model} respondeu${r.text ? ` “${r.text.slice(0, 40)}”` : ''}.`,
      latencyMs: Date.now() - start,
    };
  } catch (e) {
    return {
      target: 'gemini',
      ok: false,
      message: e instanceof GeminiError ? e.message : 'Não foi possível contatar a API do Gemini.',
      latencyMs: Date.now() - start,
    };
  }
}

/** Valida a chave do YouTube com i18nLanguages (não consome a cota de buscas). */
export async function testYouTube(
  apiKey: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<ConnectionTestResult> {
  const start = Date.now();
  if (!apiKey)
    return { target: 'youtube', ok: false, message: 'Chave do YouTube não configurada.', latencyMs: 0 };
  try {
    await validateYouTubeKey(apiKey, fetchImpl);
    return {
      target: 'youtube',
      ok: true,
      message: 'Chave do YouTube válida.',
      latencyMs: Date.now() - start,
    };
  } catch (e) {
    return {
      target: 'youtube',
      ok: false,
      message: e instanceof YouTubeError ? e.message : 'Falha ao validar a chave do YouTube.',
      latencyMs: Date.now() - start,
    };
  }
}
