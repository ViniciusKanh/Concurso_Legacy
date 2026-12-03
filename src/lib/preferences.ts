import { useEffect } from 'react';
import type { ProfileDto } from '@shared/api';

/** Aplica preferências de acessibilidade como atributos no <html> (lidos pelo CSS). */
export function applyPreferences(p: ProfileDto['preferences'] | undefined) {
  const root = document.documentElement;
  root.dataset.motion = p?.motion ?? 'system';
  root.dataset.textSize = p?.textSize ?? 'normal';
  root.dataset.decorations = p?.decorations ?? 'full';
}

export function usePreferencesEffect(p: ProfileDto['preferences'] | undefined) {
  useEffect(() => {
    applyPreferences(p);
  }, [p]);
}
