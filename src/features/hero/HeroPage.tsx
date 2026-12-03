import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_AVATAR, type AvatarConfig } from '@shared/schemas/profile';
import { api, errorMessage } from '@/lib/api';
import { keys, useDashboard, useProfile } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { LevelBadge, XPBar } from '@/components/ui/Game';
import { PixelButton } from '@/components/ui/Button';
import { AvatarEditor } from '@/features/profile/AvatarEditor';
import { PixelIcon } from '@/components/pixel/PixelIcon';

/** T73 — Perfil do Herói (versão inicial): avatar, nível, título e XP reais. */
export function HeroPage() {
  useDocumentTitle('Meu Herói');
  const profile = useProfile();
  const dashboard = useDashboard();
  const qc = useQueryClient();
  const toast = useToast();
  const save = useMutation({
    mutationFn: (a: AvatarConfig) => api('/api/profile/avatar', { method: 'PUT', body: a }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.profile });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.push('success', 'Visual do herói salvo.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const hero = dashboard.data?.hero;

  return (
    <>
      <PageHeader
        icon="helmet"
        title="Meu Herói"
        subtitle="Seu avatar evolui com o estudo real."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Meu Herói' }]}
      />
      {profile.isLoading || dashboard.isLoading ? (
        <LoadingState />
      ) : profile.isError || dashboard.isError || !hero || !profile.data ? (
        <ErrorState
          message={errorMessage(profile.error ?? dashboard.error)}
          onRetry={() => (profile.refetch(), dashboard.refetch())}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <PixelPanel title="Ficha do herói" icon="shield">
            <div className="flex flex-col gap-3">
              <p className="font-display text-2xl font-bold">{hero.displayName}</p>
              <div className="flex items-center gap-2">
                <LevelBadge level={hero.level} />
                <span className="font-display text-gold">{hero.title}</span>
              </div>
              <XPBar xp={hero.xp} currentLevelXp={hero.currentLevelXp} nextLevelXp={hero.nextLevelXp} />
              <div className="border-2 border-outline bg-night p-3 text-sm text-muted">
                <p className="mb-1 flex items-center gap-2 font-display font-bold text-gold">
                  <PixelIcon name="info" size={20} /> Regra de progressão
                </p>
                <p>
                  XP acumulado para o nível N = 100 × (N − 1)². XP vem de aulas concluídas, questões corretas,
                  avaliações e revisões — nunca de cliques repetidos. Itens cosméticos não alteram notas.
                </p>
              </div>
            </div>
          </PixelPanel>
          <ParchmentCard title="Aparência" icon="user">
            <AvatarForm
              initial={(profile.data.avatar as AvatarConfig | null) ?? DEFAULT_AVATAR}
              onSave={(a) => save.mutate(a)}
              saving={save.isPending}
            />
          </ParchmentCard>
        </div>
      )}
    </>
  );
}

function AvatarForm({
  initial,
  onSave,
  saving,
}: {
  initial: AvatarConfig;
  onSave: (a: AvatarConfig) => void;
  saving: boolean;
}) {
  const [avatar, setAvatar] = useState<AvatarConfig>(initial);
  return (
    <>
      <AvatarEditor value={avatar} onChange={setAvatar} />
      <div className="mt-4 flex justify-end">
        <PixelButton icon="check" onClick={() => onSave(avatar)} loading={saving}>
          Salvar aparência
        </PixelButton>
      </div>
    </>
  );
}
