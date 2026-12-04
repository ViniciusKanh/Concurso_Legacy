/**
 * Envio de erros do navegador ao monitoramento (Painel Admin › Monitoramento).
 * Sem dados pessoais: só a mensagem (o servidor ainda remove e-mails/números) e a rota.
 * No máximo 5 por carregamento de página, sem repetir a mesma mensagem.
 */
const sent = new Set<string>();

export function reportClientError(message: string, code = 'client_error') {
  if (import.meta.env.DEV || sent.size >= 5) return;
  const msg = message.slice(0, 400);
  if (!msg || sent.has(msg)) return;
  sent.add(msg);
  void fetch('/api/telemetry/error', {
    method: 'POST',
    keepalive: true,
    headers: { 'content-type': 'application/json', 'x-cl-request': '1' },
    body: JSON.stringify({ message: msg, route: location.pathname, code }),
  }).catch(() => undefined);
}

export function installTelemetry() {
  window.addEventListener('error', (e) => {
    // Erros de recursos (img/script) não têm "error"; ignore extensões do navegador.
    if (!e.error || /extension:\/\//.test(String(e.filename))) return;
    reportClientError(`${e.error?.name ?? 'Error'}: ${e.message}`, 'window_error');
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { name?: string; message?: string; status?: number } | undefined;
    if (r && typeof r.status === 'number' && r.status < 500) return; // erros de API esperados
    reportClientError(`${r?.name ?? 'Rejection'}: ${r?.message ?? String(e.reason)}`, 'unhandled_rejection');
  });
}
