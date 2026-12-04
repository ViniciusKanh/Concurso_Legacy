import { useQuery } from '@tanstack/react-query';
import type { IncidenceDto, PastExamDto } from '@shared/api';
import { EDITAL_CHUNK_BYTES } from '@shared/schemas/edital';
import { api, ApiRequestError } from '@/lib/api';

export const provaKeys = {
  list: ['provas'] as const,
  incidence: (s: string, y: number) => ['incidencia', s, y] as const,
};

export const useProvas = () =>
  useQuery({ queryKey: provaKeys.list, queryFn: () => api<PastExamDto[]>('/api/provas') });
export const useIncidence = (subjectId: string, years: number) =>
  useQuery({
    queryKey: provaKeys.incidence(subjectId, years),
    queryFn: () => {
      const p = new URLSearchParams();
      if (subjectId) p.set('subjectId', subjectId);
      if (years) p.set('anos', String(years));
      return api<IncidenceDto>(`/api/incidencia?${p}`);
    },
  });

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Envia a prova em partes de 2 MB (limite da Vercel) e finaliza; retorna a prova pronta para análise. */
export async function uploadProva(
  file: File,
  onProgress: (sent: number, total: number) => void,
): Promise<PastExamDto> {
  const buf = await file.arrayBuffer();
  const created = await api<PastExamDto>('/api/provas', {
    body: {
      fileName: /\.pdf$/i.test(file.name) ? file.name : `${file.name}.pdf`,
      sizeBytes: file.size,
      sha256: await sha256Hex(buf),
    },
  });
  const total = Math.ceil(file.size / EDITAL_CHUNK_BYTES);
  for (let i = 0; i < total; i++) {
    const res = await fetch(`/api/provas/${encodeURIComponent(created.id)}/chunks/${i}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'x-cl-request': '1', 'content-type': 'application/octet-stream' },
      body: file.slice(i * EDITAL_CHUNK_BYTES, (i + 1) * EDITAL_CHUNK_BYTES),
    });
    if (!res.ok) {
      const p = await res.json().catch(() => null);
      throw new ApiRequestError(
        res.status,
        p?.error?.code ?? 'http_error',
        p?.error?.message ?? 'Falha ao enviar parte do arquivo.',
      );
    }
    onProgress(Math.min(file.size, (i + 1) * EDITAL_CHUNK_BYTES), file.size);
  }
  return api<PastExamDto>(`/api/provas/${created.id}/finalize`, { method: 'POST' });
}
