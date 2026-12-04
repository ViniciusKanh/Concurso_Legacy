import type { ProfileDto } from '@shared/api';
import { useAppearanceSync } from './appearance';

/**
 * Aplica as preferências de interface da conta no documento (via controlador de aparência).
 * Preferências antigas (motion/textSize/decorations) foram migradas para `appearance` (D022).
 */
export function usePreferencesEffect(
  userId: string | null | undefined,
  p: ProfileDto['preferences'] | undefined,
) {
  useAppearanceSync(userId, p?.appearance);
}
