/**
 * Diagnóstico da Gemini API com a chave configurada (painel ou .env). Rode no seu computador:
 *   npm run gemini:diagnose                 → lista os modelos e testa os 6 primeiros sugeridos + o ativo
 *   npm run gemini:diagnose -- gemini-2.5-flash outro-modelo   → testa só os modelos informados
 *   npm run gemini:diagnose -- --all        → testa todos os modelos de texto (pode consumir cota)
 * Cada teste é uma geração mínima ("Responda OK", até 64 tokens). Mostra o motivo exato enviado
 * pelo Google em caso de falha. A chave nunca é impressa (apenas os 4 últimos caracteres).
 */
import { getDb } from '../server/db/client.js';
import { generate, GeminiError, listGenerativeModels, modelRank } from '../server/ai/gemini.js';
import { getSecretStatus, getSecretValue } from '../server/services/secrets-store.js';
import { getActiveGeminiModel, getFallbackGeminiModel } from '../server/services/settings.js';

const args = process.argv.slice(2);
const all = args.includes('--all');
const only = args.filter((a) => !a.startsWith('--'));
const db = getDb();

const status = await getSecretStatus(db, 'GEMINI_API_KEY');
const key = await getSecretValue(db, 'GEMINI_API_KEY');
if (!key) {
  console.error(
    status.source === 'painel' && !status.readable
      ? 'A chave salva no painel está ilegível (AUTH_SECRET/SECRETS_ENCRYPTION_KEY mudou). Recadastre-a no painel.'
      : 'Nenhuma chave Gemini encontrada (painel ou GEMINI_API_KEY no .env).',
  );
  process.exit(1);
}
console.info(`Chave: origem ${status.source}, final ••••${key.slice(-4)}`);
const active = await getActiveGeminiModel(db);
const fallback = await getFallbackGeminiModel(db);
console.info(`Modelo ativo: ${active.model ?? '(nenhum)'}${active.source ? ` [${active.source}]` : ''}\n`);

let models: string[];
try {
  const list = await listGenerativeModels(key);
  console.info(`Modelos de texto disponíveis: ${list.length}`);
  for (const m of list) console.info(`  · ${m.id}${m.id === active.model ? '  (ativo)' : ''}`);
  console.info('');
  models = only.length
    ? only
    : all
      ? list.map((m) => m.id)
      : [
          ...new Set([
            ...(active.model ? [active.model] : []),
            ...(fallback ? [fallback] : []),
            ...list
              .map((m) => m.id)
              .sort((a, b) => modelRank(a) - modelRank(b))
              .slice(0, 6),
          ]),
        ];
} catch (e) {
  console.error('Falha ao listar modelos:', e instanceof GeminiError ? e.message : e);
  process.exit(1);
}

let okCount = 0;
for (const model of models) {
  const t0 = Date.now();
  try {
    const r = await generate(key, model, {
      turns: [{ role: 'user', text: 'Responda apenas com a palavra OK.' }],
      maxOutputTokens: 64,
      temperature: 0,
      timeoutMs: 20_000,
      retries: 1,
    });
    okCount++;
    console.info(
      `✔ ${model} — ${Date.now() - t0} ms — resposta: ${JSON.stringify(r.text.slice(0, 40))} (fim: ${r.finishReason ?? '—'})`,
    );
  } catch (e) {
    console.info(
      `✘ ${model} — ${Date.now() - t0} ms — ${e instanceof GeminiError ? `[${e.code}] ${e.message}` : String(e)}`,
    );
  }
}
console.info(`\n${okCount}/${models.length} modelo(s) responderam.`);
if (okCount === 0)
  console.info(
    'Nenhum respondeu: confira as mensagens acima. Os casos mais comuns são cota gratuita zerada (ative o faturamento\n' +
      'no Google AI Studio ou crie a chave em um projeto com cota) e chave restrita a outras APIs no Google Cloud.',
  );
process.exit(0);
