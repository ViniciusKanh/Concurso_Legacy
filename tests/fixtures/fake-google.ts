/**
 * IA simulada para os E2E de fluxo completo (somente desenvolvimento/teste, NUNCA em produção).
 * Ativada por AI_FAKE=1 no dev server (vite.config.ts): intercepta as chamadas do servidor à Gemini,
 * ao YouTube e à Wikipédia e responde com conteúdo de demonstração verificado.
 */
import { fakeGeminiAcademia } from './demo-ai.js';
import { extraction } from './demo-edital.js';

const json = (b: unknown) =>
  new Response(JSON.stringify(b), { headers: { 'content-type': 'application/json' } });

export function installFakeGoogle() {
  const real = globalThis.fetch;
  const academia = fakeGeminiAcademia();
  if ((real as { __fakeGoogle?: boolean }).__fakeGoogle) return;
  const fake = (async (input: unknown, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('generativelanguage.googleapis.com') || url.startsWith('https://upload.example/')) {
      if (/\/models\?/.test(url))
        return json({
          models: [
            {
              name: 'models/modelo-demo',
              displayName: 'Modelo de demonstração',
              supportedGenerationMethods: ['generateContent'],
              inputTokenLimit: 100000,
              outputTokenLimit: 8192,
            },
          ],
        });
      const body = typeof init?.body === 'string' ? init.body : '';
      if (body.includes('Você é o Escriba'))
        return json({
          candidates: [{ content: { parts: [{ text: JSON.stringify(extraction) }] }, finishReason: 'STOP' }],
          modelVersion: 'modelo-demo',
        });
      return academia(input as RequestInfo, init);
    }
    if (url.includes('youtube.googleapis.com') || url.includes('googleapis.com/youtube'))
      return json({ items: [] });
    if (url.includes('wikipedia.org')) return json({ pages: [] });
    return real(input as RequestInfo, init);
  }) as typeof fetch & { __fakeGoogle?: boolean };
  fake.__fakeGoogle = true;
  globalThis.fetch = fake;
}
