import { ApiRequestError } from './api';
import type { ProfileDto } from '@shared/api';

const SIZE = 256;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

/**
 * Recorta a foto em quadrado (centro), reduz para 256×256 e reexporta em WebP (ou JPEG).
 * A reexportação pelo canvas descarta metadados EXIF (ex.: localização GPS da câmera).
 */
export async function preparePhoto(file: File, zoom = 1): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp|gif|heic|heif)$/.test(file.type)) throw new Error('Escolha uma imagem PNG, JPEG ou WebP.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Imagem muito grande (máximo de 15 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Não foi possível ler esta imagem.'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight) / Math.max(1, zoom);
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Seu navegador não permite processar imagens.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
    const toBlob = (type: string, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
    let blob = await toBlob('image/webp', 0.86);
    if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.88);
    if (!blob) throw new Error('Falha ao preparar a imagem.');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadPhoto(blob: Blob): Promise<ProfileDto> {
  const res = await fetch('/api/profile/photo', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'x-cl-request': '1', 'content-type': blob.type },
    body: blob,
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || payload.error) {
    throw new ApiRequestError(res.status, payload?.error?.code ?? 'http_error', payload?.error?.message ?? 'Falha ao enviar a foto.');
  }
  return payload.data as ProfileDto;
}

export const photoUrl = (version: string | null) => (version ? `/api/profile/photo?v=${encodeURIComponent(version)}` : null);
