import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { getEnv } from '../env.js';

/**
 * Cifra de segredos guardados no banco (AES-256-GCM, IV aleatório de 96 bits, tag de autenticação).
 * Chave: SECRETS_ENCRYPTION_KEY (32 bytes em base64/base64url) ou, na ausência, HKDF-SHA256 do AUTH_SECRET.
 * Atenção: trocar AUTH_SECRET sem SECRETS_ENCRYPTION_KEY torna os segredos salvos ilegíveis (será preciso recadastrar).
 */
export type KeySource = 'dedicated' | 'derived';

function dedicatedKey(): Buffer | null {
  const dedicated = process.env.SECRETS_ENCRYPTION_KEY?.trim();
  if (!dedicated) return null;
  const k = Buffer.from(dedicated.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  if (k.length !== 32) throw new Error('SECRETS_ENCRYPTION_KEY deve conter exatamente 32 bytes em base64.');
  return k;
}

function derivedKey(): Buffer {
  return Buffer.from(hkdfSync('sha256', getEnv().AUTH_SECRET, 'concurso-legacy', 'app-secrets-v1', 32));
}

/** Chave de cifra atual: a dedicada, se configurada; senão, derivada do AUTH_SECRET. */
function key(): { key: Buffer; source: KeySource } {
  const k = dedicatedKey();
  return k ? { key: k, source: 'dedicated' } : { key: derivedKey(), source: 'derived' };
}

/** Chave correspondente à origem registrada na linha (permite ler e recifrar valores antigos). */
function keyFor(source: KeySource | undefined): Buffer | null {
  if (source === 'derived') return derivedKey();
  if (source === 'dedicated') return dedicatedKey();
  return key().key;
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
export function decryptSecret(row: {
  ciphertext: string;
  iv: string;
  tag: string;
  keySource?: KeySource;
}): string | null {
  try {
    const k = keyFor(row.keySource);
    if (!k) return null;
    const decipher = createDecipheriv('aes-256-gcm', k, Buffer.from(row.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(row.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(row.ciphertext, 'base64')), decipher.final()]).toString(
      'utf8',
    );
  } catch {
    return null;
  }
}
