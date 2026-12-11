import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { HallDto } from '@shared/api';
import { api } from './api';

/** Salão dos Mestres (D024): estado do salão de um cargo (ou do concurso ativo). */
export const tutorKeys = {
  hall: (positionId: string | null) => ['tutors', 'hall', positionId ?? 'ativo'] as const,
  conversations: (tutorId: string) => ['tutors', 'conversations', tutorId] as const,
};

export function useHall(positionId: string | null) {
  return useQuery({
    queryKey: tutorKeys.hall(positionId),
    queryFn: () =>
      api<HallDto>(`/api/tutors/hall${positionId ? `?positionId=${encodeURIComponent(positionId)}` : ''}`),
  });
}

/**
 * Movimento permitido? Respeita o sistema (prefers-reduced-motion) e as preferências da conta
 * (data-animations / data-reduced-motion no <html>, D022).
 */
export function useMotionAllowed(): boolean {
  const read = () => {
    if (typeof window === 'undefined') return false;
    const html = document.documentElement;
    if (html.dataset.animations === 'false' || html.dataset.reducedMotion === 'true') return false;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  };
  const [allowed, setAllowed] = useState(read);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(read());
    mq?.addEventListener?.('change', update);
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-animations', 'data-reduced-motion'],
    });
    return () => {
      mq?.removeEventListener?.('change', update);
      mo.disconnect();
    };
  }, []);
  return allowed;
}
