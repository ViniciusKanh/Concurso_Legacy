import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { getEnv } from '../env.js';

/**
 * Cifra de segredos guardados no banco (AES-256-GCM, IV aleatório de 96 bits, tag de autenticação).
 * Chave: SECRETS_ENCRYPTION_KEY (32 bytes em base64/base64url) ou, na ausência, HKDF-SHA256 do AUTH_SECRET.
 * Atenção: trocar AUTH_SECRET sem SECRETS_ENCRYPTION_KEY torna os segredos salvos ilegíveis (será preciso recadastrar).
 */
export type KeySource = 'dedicated' | 'derived';

function key(): { key: Buffer; source: KeySource } {
  const dedicated = process.env.SECRETS_ENCRYPTION_KEY?.trim();
  if (dedicated) {
    const k = Buffer.from(dedicated.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
    if (k.length !== 32) throw new Error('SECRETS_ENCRYPTION_KEY deve conter exatamente 32 bytes em base64.');
    return { key: k, source: 'dedicated' };
  }
  const derived = Buffer.from(
    hkdfSync('sha256', getEnv().AUTH_SECRET, 'concurso-legacy', 'app-secrets-v1', 32),
  );
  return { key: derived, source: 'derived' };
}

export function encryptSecret(plain: string): {
  ciphertext: string;
  iv: string;
  tag: string;
  keySource: KeySource;
} {
  const { key: k, source } = key();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', k, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    keySource: source,
  };
}

/** Retorna null se o segredo não puder ser decifrado (chave trocada ou dado adulterado). */
export function decryptSecret(row: { ciphertext: string; iv: string; tag: string }): string | null {
  try {
    const { key: k } = key();
    const decipher = createDecipheriv('aes-256-gcm', k, Buffer.from(row.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(row.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(row.ciphertext, 'base64')), decipher.final()]).toString(
      'utf8',
    );
  } catch {
    return null;
  }
}
