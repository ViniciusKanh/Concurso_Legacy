import { ApiRequestError } from './api';
import type { ProfileDto } from '@shared/api';

/** Lado do retrato salvo (quadrado). */
export const PHOTO_SIZE = 384;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

export function validatePhotoFile(file: File): void {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Escolha uma imagem PNG, JPEG ou WebP.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Imagem muito grande (máximo de 15 MB).');
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Não foi possível ler esta imagem.'));
    i.src = url;
  });
}

/** Área de recorte em pixels da imagem original. */
export interface CropRect {
  sx: number;
  sy: number;
  side: number;
}

/**
 * Recorta a área escolhida, reduz para PHOTO_SIZE×PHOTO_SIZE e reexporta em WebP (ou JPEG).
 * A reexportação pelo canvas descarta metadados EXIF (ex.: localização GPS da câmera).
 */
export async function cropToBlob(img: HTMLImageElement, rect: CropRect): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_SIZE;
  canvas.height = PHOTO_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não permite processar imagens.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, rect.sx, rect.sy, rect.side, rect.side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  const toBlob = (type: string, q: number) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, q));
  let blob = await toBlob('image/webp', 0.86);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.88);
  if (!blob) throw new Error('Falha ao preparar a imagem.');
  return blob;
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
    throw new ApiRequestError(
      res.status,
      payload?.error?.code ?? 'http_error',
      payload?.error?.message ?? 'Falha ao enviar a foto.',
    );
  }
  return payload.data as ProfileDto;
}

export const photoUrl = (version: string | null) =>
  version ? `/api/profile/photo?v=${encodeURIComponent(version)}` : null;
