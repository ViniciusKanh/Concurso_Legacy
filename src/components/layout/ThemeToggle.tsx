/**
 * Atalho do HUD para alternar o tema (D022). Aplica na hora (otimista) e salva na conta;
 * se o servidor recusar, volta ao tema anterior e avisa — nunca anuncia sucesso sem resposta.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { THEME_LABEL, type Appearance } from '@shared/schemas/appearance';
import type { ProfileDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys, useProfile } from '@/lib/session';
import { applyAppearance, isPreviewActive } from '@/lib/appearance';
import { useToast } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';

export function ThemeToggle() {
  const profile = useProfile();
  const qc = useQueryClient();
  const toast = useToast();
  const current = profile.data?.preferences.appearance;
  const m = useMutation({
    mutationFn: (a: Appearance) => api<ProfileDto>('/api/profile/appearance', { method: 'PATCH', body: a }),
    onMutate: (a) => {
      applyAppearance(a);
      return { previous: current };
    },
    onSuccess: (d) => {
      qc.setQueryData(keys.profile, d);
      toast.push('success', `Tema ${THEME_LABEL[d.preferences.appearance.theme]} salvo na sua conta.`);
    },
    onError: (e, _a, ctx) => {
      if (ctx?.previous) applyAppearance(ctx.previous);
      toast.push('error', `Não foi possível trocar o tema: ${errorMessage(e)}`);
    },
  });
  if (!current) return null;
  const next = current.theme === 'reino-legacy' ? 'investigacao' : 'reino-legacy';
  const label = `Alternar para o tema ${THEME_LABEL[next]}`;
  return (
    <button
      type="button"
      className="hud-btn"
      aria-label={label}
      title={label}
      disabled={m.isPending || isPreviewActive()}
      onClick={() => m.mutate({ ...current, theme: next })}
      data-testid="alternar-tema"
    >
      <PixelIcon name={next === 'investigacao' ? 'search' : 'castle'} size={26} />
    </button>
  );
}
