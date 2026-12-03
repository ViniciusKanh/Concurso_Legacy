import { Fragment, type ReactNode } from 'react';
import { parseBlocks } from './markdown';

/**
 * Renderizador mínimo de Markdown para respostas da IA.
 * Gera apenas elementos React (texto escapado pelo React); nunca usa dangerouslySetInnerHTML,
 * não renderiza HTML bruto, imagens nem links clicáveis (URLs aparecem como texto).
 * Suporta: títulos (#, ##, ###), listas (-, *, 1.), citações (>), blocos de código (```),
 * **negrito**, *itálico* e `código`.
 */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('**')) out.push(<strong key={k}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`'))
      out.push(
        <code key={k} className="bg-night/10 px-1 font-mono text-[0.92em]">
          {t.slice(1, -1)}
        </code>,
      );
    else out.push(<em key={k}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function SafeMarkdown({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-2 leading-relaxed">
      {parseBlocks(text).map((b, i) => {
        const k = `b${i}`;
        switch (b.kind) {
          case 'h':
            return (
              <p
                key={k}
                className={
                  b.level === 1 ? 'font-display text-xl font-bold' : 'font-display text-lg font-bold'
                }
              >
                {inline(b.text, k)}
              </p>
            );
          case 'ul':
          case 'ol': {
            const L = b.kind;
            return (
              <L key={k} className={L === 'ul' ? 'list-disc pl-6' : 'list-decimal pl-6'}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, `${k}-${j}`)}</li>
                ))}
              </L>
            );
          }
          case 'quote':
            return (
              <blockquote key={k} className="border-l-4 border-gold-dark pl-3 italic">
                {inline(b.text, k)}
              </blockquote>
            );
          case 'code':
            return (
              <pre key={k} className="overflow-x-auto bg-night p-2 font-mono text-sm text-parchment">
                {b.text}
              </pre>
            );
          default:
            return (
              <p key={k}>
                {inline(b.text, k).map((n, j) => (
                  <Fragment key={j}>{n}</Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
}
