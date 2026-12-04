import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      remove: (id: string) => void;
    };
  }
}

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loader: Promise<void> | null = null;
function loadScript(): Promise<void> {
  loader ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loader = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return loader;
}

/** Verificação anti-robô (Cloudflare Turnstile), exibida só quando o administrador ativa no painel. */
export function Turnstile({
  siteKey,
  onToken,
  onError,
}: {
  siteKey: string;
  onToken: (t: string) => void;
  /** Código de erro do widget (ex.: 110200 = domínio não autorizado). */
  onError?: (code: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  const errCb = useRef(onError);
  useEffect(() => {
    cb.current = onToken;
    errCb.current = onError;
  });
  useEffect(() => {
    let id: string | null = null;
    let alive = true;
    loadScript()
      .then(() => {
        if (!alive || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          language: 'pt-br',
          callback: (t: string) => cb.current(t),
          'expired-callback': () => cb.current(''),
          'error-callback': (code: string) => {
            cb.current('');
            errCb.current?.(String(code ?? ''));
          },
        });
      })
      .catch(() => {
        cb.current('');
        errCb.current?.('script');
      });
    return () => {
      alive = false;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey]);
  return <div ref={ref} className="min-h-[65px]" aria-label="Verificação anti-robô" />;
}
