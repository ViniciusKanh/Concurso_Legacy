import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { getEnv } from '../env.js';

export const newId = (): string => randomUUID();

/** Token opaco de alta entropia (256 bits) em base64url. */
export const newToken = (): string => randomBytes(32).toString('base64url');

/** Hash com pepper (AUTH_SECRET): o banco nunca guarda tokens em claro. */
export function hashToken(token: string): string {
  return createHmac('sha256', getEnv().AUTH_SECRET).update(token).digest('hex');
}

export const nowIso = (): string => new Date().toISOString();
export const addSeconds = (date: Date, s: number): Date => new Date(date.getTime() + s * 1000);
