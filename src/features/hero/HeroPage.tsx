import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_AVATAR, normalizeAvatar, OUTFITS, type AvatarConfig } from '@shared/domain/avatar';
import { EDUCATION } from '@shared/schemas/profile';
import type { ProfileDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys, useDashboard, useProfile } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { LevelBadge, StatusBadge, XPBar } from '@/components/ui/Game';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { HeroPortrait } from '@/components/pixel/HeroPortrait';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { AvatarEditor } from '@/features/profile/AvatarEditor';
import { PhotoUploader } from '@/features/profile/PhotoUploader';
import { cn } from '@/lib/cn';

/** T73 — Meu Herói: retrato (foto ou avatar), ficha, progressão e forja do avatar. */
export function HeroPage() {
  useDocumentTitle('Meu Herói');
  const profile = useProfile();
  const dashboard = useDashboard();
  const qc = useQueryClient();
  const toast = useToast();
  const saveAvatar = useMutation({
    mutationFn: (a: AvatarConfig) => api<ProfileDto>('/api/profile/avatar', { method: 'PUT', body: a }),
    onSuccess: (p) => {
      qc.setQueryData(keys.profile, p);
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.push('success', 'Visual do herói salvo.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const setDisplay = useMutation({
    mutationFn: (d: 'avatar' | 'photo') =>
      api<ProfileDto>('/api/profile', { method: 'PATCH', body: { avatarDisplay: d } }),
    onSuccess: (p) => {
      qc.setQueryData(keys.profile, p);
      qc.invalidateQueries({ queryKey: keys.dashboard });
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const hero = dashboard.data?.hero;
  const p = profile.data;

  return (
    <>
      <PageHeader
        icon="helmet"
        title="Meu Herói"
        subtitle="Seu retrato, sua ficha e a forja do avatar."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Meu Herói' }]}
      />
      {profile.isLoading || dashboard.isLoading ? (
        <LoadingState />
      ) : profile.isError || dashboard.isError || !hero || !p ? (
        <ErrorState
          message={errorMessage(profile.error ?? dashboard.error)}
          onRetry={() => (profile.refetch(), dashboard.refetch())}
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
          <div className="flex flex-col gap-4">
            <PixelPanel title="Ficha do herói" icon="shield">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="frame frame-gold bg-surface">
                  <HeroPortrait
                    avatar={p.avatar}
                    display={p.avatarDisplay}
                    photoVersion={p.photoUpdatedAt}
                    size={168}
                    spriteScale={4}
                    label={`Retrato de ${p.displayName}`}
                  />
                </div>
                <div>
                  <p className="font-display text-2xl font-bold">{p.displayName}</p>
                  {p.fullName ? <p className="text-sm text-muted">{p.fullName}</p> : null}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <LevelBadge level={hero.level} />
                  <span className="font-display text-gold">{hero.title}</span>
                  {p.avatar ? (
                    <StatusBadge tone="ai">
                      {OUTFITS[normalizeAvatar(p.avatar)?.outfit ?? 'cavaleiro']}
                    </StatusBadge>
                  ) : null}
                </div>
                <div className="w-full">
                  <XPBar xp={hero.xp} currentLevelXp={hero.currentLevelXp} nextLevelXp={hero.nextLevelXp} />
                </div>
                <div className="flex w-full flex-col gap-1" role="radiogroup" aria-label="Retrato exibido">
                  <p className="text-left text-sm font-semibold">Retrato exibido no jogo</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['avatar', 'photo'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        role="radio"
                        aria-checked={p.avatarDisplay === d}
                        disabled={d === 'photo' && !p.photoUpdatedAt}
                        onClick={() => setDisplay.mutate(d)}
                        className={cn(
                          'min-h-[44px] border-2 border-outline font-display font-bold disabled:opacity-50',
                          p.avatarDisplay === d
                            ? 'bg-gold text-ink'
                            : 'bg-surface-2 text-parchment hover:bg-surface-3',
                        )}
                      >
                        {d === 'avatar' ? 'Avatar' : 'Minha foto'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </PixelPanel>
            <ParchmentCard title="Retrato" icon="user" ribbon="blue">
              <PhotoUploader hasPhoto={Boolean(p.photoUpdatedAt)} />
            </ParchmentCard>
            <ParchmentCard
              title="Sobre mim"
              icon="scroll"
              ribbon="emerald"
              action={
                <PixelLinkButton to="/app/configuracoes" size="sm" variant="ghost">
                  Editar
                </PixelLinkButton>
              }
            >
              {p.bio ? (
                <p className="mb-2 italic">“{p.bio}”</p>
              ) : (
                <p className="mb-2 text-sm text-ink-soft">
                  Escreva um lema ou uma apresentação em Configurações.
                </p>
              )}
              <dl className="grid gap-1 text-sm">
                {[
                  ['Cidade', p.city ? `${p.city}${p.state ? ` – ${p.state}` : ''}` : p.state],
                  ['Ocupação', p.occupation],
                  [
                    'Formação',
                    [p.education ? EDUCATION[p.education as keyof typeof EDUCATION] : null, p.studyField]
                      .filter(Boolean)
                      .join(' · ') || null,
                  ],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="font-bold">{k}:</dt>
                    <dd>{v || '—'}</dd>
                  </div>
                ))}
              </dl>
            </ParchmentCard>
          </div>
          <ParchmentCard title="Forja do Herói" icon="swords" ribbon="violet">
            <AvatarForm
              initial={normalizeAvatar(p.avatar) ?? DEFAULT_AVATAR}
              onSave={(a) => saveAvatar.mutate(a)}
              saving={saveAvatar.isPending}
            />
            <p className="mt-3 flex items-center gap-2 text-xs text-ink-soft">
              <PixelIcon name="info" size={16} /> Personalização cosmética: não altera notas, XP nem acesso a
              conteúdos.
            </p>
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
  const dirty = JSON.stringify(avatar) !== JSON.stringify(initial);
  return (
    <>
      <AvatarEditor value={avatar} onChange={setAvatar} />
      <div className="mt-4 flex items-center justify-end gap-3">
        {dirty ? <span className="text-sm text-ink-soft">Alterações não salvas</span> : null}
        <PixelButton icon="check" onClick={() => onSave(avatar)} loading={saving} disabled={!dirty}>
          Salvar aparência
        </PixelButton>
      </div>
    </>
  );
}
