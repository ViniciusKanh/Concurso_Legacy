import { useQuery } from '@tanstack/react-query';
import type { AiReadinessDto, PublicInfoDto } from '@shared/api';
import { api } from './api';

/** Informações públicas da plataforma (manutenção, controlador LGPD, e-mail, CAPTCHA). */
export function usePublicInfo() {
  return useQuery({
    queryKey: ['public-info'],
    queryFn: () => api<PublicInfoDto>('/api/public/info'),
    staleTime: 60_000,
    retry: 1,
  });
}

/** O que falta para o usuário usar a IA (chave própria, e-mail confirmado, limites do dia). */
export function useAiReadiness(enabled = true) {
  return useQuery({
    queryKey: ['me', 'ai'],
    queryFn: () => api<AiReadinessDto>('/api/me/ai'),
    staleTime: 30_000,
    enabled,
  });
}
