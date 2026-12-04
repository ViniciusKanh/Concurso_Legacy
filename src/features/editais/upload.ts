import type { EditalDetailDto, EditalSummaryDto } from '@shared/api';
import { EDITAL_CHUNK_BYTES, EDITAL_MAX_BYTES } from '@shared/schemas/edital';
import { api, ApiRequestError } from '@/lib/api';

export const editalKeys = {
  list: ['editais'] as const,
  one: (id: string) => ['editais', id] as const,
  syllabus: ['syllabus'] as const,
};

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function validatePdf(file: File): string | null {
  if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return 'Escolha um arquivo PDF.';
  if (file.size > EDITAL_MAX_BYTES) return 'O PDF deve ter no máximo 30 MB.';
  if (file.size < 100) return 'Arquivo vazio.';
  return null;
}

async function putChunk(id: string, idx: number, data: Blob): Promise<void> {
  const res = await fetch(`/api/editais/${encodeURIComponent(id)}/chunks/${idx}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'x-cl-request': '1', 'content-type': 'application/octet-stream' },
    body: data,
  });
  if (!res.ok) {
    const p = await res.json().catch(() => null);
    throw new ApiRequestError(
      res.status,
      p?.error?.code ?? 'http_error',
      p?.error?.message ?? 'Falha ao enviar parte do arquivo.',
    );
  }
}

/**
 * Envia o PDF em partes de 2 MB (abaixo do limite de corpo da Vercel), com progresso real em bytes.
 * Cada parte é reenviada até 2 vezes em caso de falha de rede.
 */
export async function uploadEdital(
  file: File,
  opts: { positionId: string; isCurrent: boolean; positionHint: string | null },
  onProgress: (sentBytes: number, totalBytes: number) => void,
): Promise<EditalSummaryDto> {
  const buf = await file.arrayBuffer();
  const created = await api<EditalSummaryDto>('/api/editais', {
    body: {
      positionId: opts.positionId,
      fileName: file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`,
      sizeBytes: file.size,
      sha256: await sha256Hex(buf),
      isCurrent: opts.isCurrent,
      positionHint: opts.positionHint,
    },
  });
  const total = Math.ceil(file.size / EDITAL_CHUNK_BYTES);
  for (let i = 0; i < total; i++) {
    const part = file.slice(i * EDITAL_CHUNK_BYTES, (i + 1) * EDITAL_CHUNK_BYTES);
    for (let attempt = 0; ; attempt++) {
      try {
        await putChunk(created.id, i, part);
        break;
      } catch (e) {
        if (attempt >= 2 || (e instanceof ApiRequestError && e.status < 500 && e.status !== 0)) throw e;
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    onProgress(Math.min(file.size, (i + 1) * EDITAL_CHUNK_BYTES), file.size);
  }
  return api<EditalSummaryDto>(`/api/editais/${created.id}/finalize`, { method: 'POST' });
}

export function extractEdital(id: string): Promise<EditalDetailDto> {
  return api<EditalDetailDto>(`/api/editais/${encodeURIComponent(id)}/extract`, { method: 'POST' });
}

export function fmtBytes(n: number): string {
  return n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
