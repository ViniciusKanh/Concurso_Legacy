import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { EDUCATION, EXPERIENCE, GOALS, INTEREST_AREAS, UFS, type Preferences } from '@shared/schemas/profile';
import type { ProfileDto } from '@shared/api';
import { api, ApiRequestError, errorMessage, fieldErrors } from '@/lib/api';
import { keys, useLogout, useProfile, useSession } from '@/lib/session';
import { applyPreferences } from '@/lib/preferences';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader, Tabs } from '@/components/ui/Navigation';
import { ParchmentCard } from '@/components/ui/Panel';
import { ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { FormField, Input, PasswordInput, Select } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { StatusBadge } from '@/components/ui/Game';
import { AvailabilityEditor } from '@/features/profile/AvailabilityEditor';
import { ChoiceGrid } from '@/features/profile/ChoiceGrid';
import { BR_TIMEZONES } from '@/features/profile/timezones';

type Ed = keyof typeof EDUCATION;
type Ex = keyof typeof EXPERIENCE;
type In = keyof typeof INTEREST_AREAS;
type Go = keyof typeof GOALS;

function useSaved() {
  const qc = useQueryClient();
  const toast = useToast();
  return (p: ProfileDto, msg = 'Alterações salvas.') => {
    qc.setQueryData(keys.profile, p);
    qc.invalidateQueries({ queryKey: keys.dashboard });
    qc.invalidateQueries({ queryKey: keys.session });
    toast.push('success', msg);
  };
}

function ProfileTab({ p }: { p: ProfileDto }) {
  const saved = useSaved();
  const [f, setF] = useState<{
    displayName: string;
    timezone: string;
    education: Ed | null;
    experience: Ex | null;
    interests: In[];
    goal: Go | null;
    goalNote: string;
    fullName: string;
    bio: string;
    city: string;
    state: string;
    occupation: string;
    studyField: string;
  }>({
    displayName: p.displayName,
    timezone: p.timezone,
    education: (p.education as Ed) ?? null,
    experience: (p.experience as Ex) ?? null,
    interests: p.interests as In[],
    goal: (p.goal as Go) ?? null,
    goalNote: p.goalNote ?? '',
    fullName: p.fullName ?? '',
    bio: p.bio ?? '',
    city: p.city ?? '',
    state: p.state ?? '',
    occupation: p.occupation ?? '',
    studyField: p.studyField ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () =>
      api<ProfileDto>('/api/profile', {
        method: 'PATCH',
        body: {
          ...f,
          goalNote: f.goalNote.trim() || null,
          fullName: f.fullName.trim() || null,
          bio: f.bio.trim() || null,
          city: f.city.trim() || null,
          state: f.state || null,
          occupation: f.occupation.trim() || null,
          studyField: f.studyField.trim() || null,
        },
      }),
    onSuccess: (d) => saved(d, 'Perfil atualizado.'),
    onError: (e) => setErrors(fieldErrors(e)),
  });
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setErrors({});
        m.mutate();
      }}
      noValidate
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Nome do herói" error={errors.displayName} required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              value={f.displayName}
              maxLength={60}
              onChange={(e) => setF({ ...f, displayName: e.target.value })}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField label="Fuso horário" error={errors.timezone}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              value={f.timezone}
              onChange={(e) => setF({ ...f, timezone: e.target.value })}
              aria-describedby={describedBy}
            >
              {BR_TIMEZONES.map(([tz, l]) => (
                <option key={tz} value={tz}>
                  {l}
                </option>
              ))}
            </Select>
          )}
        </FormField>
      </div>
      <fieldset className="grid gap-3 border-2 border-parchment-3 bg-[#fbf3de] p-3 sm:grid-cols-2">
        <legend className="px-1 font-display text-lg font-bold">Sobre você</legend>
        <FormField label="Nome completo (opcional)" error={errors.fullName}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              value={f.fullName}
              maxLength={120}
              autoComplete="name"
              onChange={(e) => setF({ ...f, fullName: e.target.value })}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField label="Ocupação atual" error={errors.occupation}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              value={f.occupation}
              maxLength={100}
              placeholder="Ex.: Analista de dados"
              onChange={(e) => setF({ ...f, occupation: e.target.value })}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField label="Cidade" error={errors.city}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              value={f.city}
              maxLength={80}
              autoComplete="address-level2"
              onChange={(e) => setF({ ...f, city: e.target.value })}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField label="Estado (UF)" error={errors.state}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              value={f.state}
              onChange={(e) => setF({ ...f, state: e.target.value })}
              aria-describedby={describedBy}
            >
              <option value="">Não informar</option>
              {UFS.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label="Curso / área de formação" error={errors.studyField} className="sm:col-span-2">
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              value={f.studyField}
              maxLength={100}
              placeholder="Ex.: Engenharia de Computação"
              onChange={(e) => setF({ ...f, studyField: e.target.value })}
              aria-describedby={describedBy}
              invalid={invalid}
            />
          )}
        </FormField>
        <FormField
          label="Lema ou apresentação"
          hint={`${f.bio.length}/280`}
          error={errors.bio}
          className="sm:col-span-2"
        >
          {({ id, describedBy, invalid }) => (
            <textarea
              id={id}
              className="pixel-input min-h-[80px]"
              maxLength={280}
              value={f.bio}
              onChange={(e) => setF({ ...f, bio: e.target.value })}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
            />
          )}
        </FormField>
      </fieldset>
      <ChoiceGrid
        legend="Formação"
        options={EDUCATION}
        value={f.education ? [f.education] : []}
        onChange={(v) => setF({ ...f, education: v[0] ?? null })}
      />
      <ChoiceGrid
        legend="Experiência com concursos"
        options={EXPERIENCE}
        value={f.experience ? [f.experience] : []}
        onChange={(v) => setF({ ...f, experience: v[0] ?? null })}
      />
      <ChoiceGrid
        legend="Áreas de interesse (até 6)"
        options={INTEREST_AREAS}
        value={f.interests}
        onChange={(v) => setF({ ...f, interests: v })}
        multiple
        columns={3}
        error={errors.interests}
      />
      <ChoiceGrid
        legend="Objetivo principal"
        options={GOALS}
        value={f.goal ? [f.goal] : []}
        onChange={(v) => setF({ ...f, goal: v[0] ?? null })}
      />
      <FormField label="Detalhe do objetivo (opcional)" error={errors.goalNote}>
        {({ id, describedBy, invalid }) => (
          <Input
            id={id}
            value={f.goalNote}
            maxLength={200}
            onChange={(e) => setF({ ...f, goalNote: e.target.value })}
            aria-describedby={describedBy}
            invalid={invalid}
          />
        )}
      </FormField>
      {m.error && !Object.keys(errors).length ? (
        <p role="alert" className="font-semibold text-ruby-dark">
          {errorMessage(m.error)}
        </p>
      ) : null}
      <div className="flex justify-end">
        <PixelButton type="submit" icon="check" loading={m.isPending}>
          Salvar perfil
        </PixelButton>
      </div>
    </form>
  );
}

function AvailabilityTab({ p }: { p: ProfileDto }) {
  const saved = useSaved();
  const [v, setV] = useState<number[]>(p.availability?.minutesByWeekday ?? [0, 0, 0, 0, 0, 0, 0]);
  const m = useMutation({
    mutationFn: () =>
      api<ProfileDto>('/api/profile/availability', { method: 'PUT', body: { minutesByWeekday: v } }),
    onSuccess: (d) => saved(d, 'Disponibilidade atualizada.'),
  });
  return (
    <div className="flex flex-col gap-3">
      <AvailabilityEditor value={v} onChange={setV} error={m.error ? errorMessage(m.error) : undefined} />
      <p className="text-sm text-ink-soft">
        Quando houver um plano ativo, mudanças de disponibilidade afetarão apenas atividades futuras (o
        histórico é preservado).
      </p>
      <div className="flex justify-end">
        <PixelButton icon="check" onClick={() => m.mutate()} loading={m.isPending}>
          Salvar disponibilidade
        </PixelButton>
      </div>
    </div>
  );
}

function InterfaceTab({ p }: { p: ProfileDto }) {
  const saved = useSaved();
  const [prefs, setPrefs] = useState<Preferences>(p.preferences as Preferences);
  useEffect(() => applyPreferences(prefs), [prefs]);
  const m = useMutation({
    mutationFn: () => api<ProfileDto>('/api/profile/preferences', { method: 'PUT', body: prefs }),
    onSuccess: (d) => saved(d, 'Preferências salvas.'),
    onError: () => applyPreferences(p.preferences),
  });
  return (
    <div className="flex flex-col gap-4">
      <ChoiceGrid
        legend="Movimento e animações"
        options={{
          system: 'Seguir o sistema operacional',
          reduced: 'Reduzir movimento',
          full: 'Animações completas',
        }}
        value={[prefs.motion]}
        onChange={(v) => setPrefs({ ...prefs, motion: (v[0] as Preferences['motion']) ?? 'system' })}
        columns={3}
      />
      <ChoiceGrid
        legend="Tamanho do texto"
        options={{ normal: 'Padrão', large: 'Ampliado' }}
        value={[prefs.textSize]}
        onChange={(v) => setPrefs({ ...prefs, textSize: (v[0] as Preferences['textSize']) ?? 'normal' })}
      />
      <ChoiceGrid
        legend="Elementos decorativos"
        options={{ full: 'Cenários e personagens completos', reduced: 'Modo leitura (menos ornamentos)' }}
        value={[prefs.decorations]}
        onChange={(v) => setPrefs({ ...prefs, decorations: (v[0] as Preferences['decorations']) ?? 'full' })}
      />
      <ChoiceGrid
        legend="Sons"
        options={{ off: 'Desativados', on: 'Ativados' }}
        value={[prefs.sound ? 'on' : 'off']}
        onChange={(v) => setPrefs({ ...prefs, sound: v[0] === 'on' })}
      />
      <p className="text-sm text-ink-soft">
        A versão 0.1 ainda não possui efeitos sonoros; sua preferência fica registrada e será respeitada
        quando eles forem adicionados.
      </p>
      <div className="flex justify-end">
        <PixelButton icon="check" onClick={() => m.mutate()} loading={m.isPending}>
          Salvar preferências
        </PixelButton>
      </div>
    </div>
  );
}

function PrivacyTab() {
  const session = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const resend = useMutation({
    mutationFn: () =>
      api<{ delivered: boolean; alreadyVerified: boolean }>('/api/auth/email/resend', { method: 'POST' }),
    onSuccess: (r) =>
      toast.push(
        r.delivered ? 'success' : 'info',
        r.alreadyVerified
          ? 'E-mail já verificado.'
          : r.delivered
            ? 'Link de verificação enviado.'
            : 'Envio de e-mails ainda não configurado nesta versão.',
      ),
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const exp = useMutation({
    mutationFn: () => api<unknown>('/api/account/export'),
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `concurso-legacy-meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.push('success', 'Exportação gerada.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: () => api('/api/account', { method: 'DELETE', body: { password, confirmation } }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(keys.session, { user: null });
      navigate('/', { replace: true });
    },
  });
  const user = session.data?.user;
  return (
    <div className="flex flex-col gap-5">
      <section>
        <h3 className="text-lg font-bold">Conta</h3>
        <p className="flex flex-wrap items-center gap-2">
          {user?.email}
          {user?.emailVerified ? (
            <StatusBadge tone="success">Verificado</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Não verificado</StatusBadge>
          )}
          {user?.role === 'admin' ? <StatusBadge tone="ai">Administrador</StatusBadge> : null}
        </p>
        {!user?.emailVerified ? (
          <PixelButton
            className="mt-2"
            size="sm"
            variant="secondary"
            onClick={() => resend.mutate()}
            loading={resend.isPending}
          >
            Reenviar verificação
          </PixelButton>
        ) : null}
      </section>
      <section>
        <h3 className="text-lg font-bold">Sessão</h3>
        <PixelButton
          variant="ghost"
          icon="door"
          onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })}
          loading={logout.isPending}
        >
          Encerrar sessão
        </PixelButton>
      </section>
      <section>
        <h3 className="text-lg font-bold">Seus dados</h3>
        <p className="mb-2 text-sm text-ink-soft">
          Baixe uma cópia dos seus dados em JSON (perfil, concursos, progresso e atividade). Senhas e tokens
          nunca são exportados.
        </p>
        <PixelButton variant="secondary" icon="scroll" onClick={() => exp.mutate()} loading={exp.isPending}>
          Exportar meus dados
        </PixelButton>
      </section>
      <section className="border-2 border-ruby-dark bg-[#fbe1de] p-3">
        <h3 className="text-lg font-bold text-ruby-dark">Excluir conta</h3>
        <p className="mb-2 text-sm">
          A exclusão é definitiva: perfil, concursos, sessões e progresso são apagados.
        </p>
        <PixelButton variant="danger" icon="warning" onClick={() => setOpen(true)}>
          Excluir minha conta
        </PixelButton>
      </section>
      <ConfirmDialog
        open={open}
        onCancel={() => {
          setOpen(false);
          del.reset();
        }}
        onConfirm={() => del.mutate()}
        loading={del.isPending}
        title="Excluir conta definitivamente?"
        confirmLabel="Excluir para sempre"
        description={<p>Esta ação não pode ser desfeita. Confirme sua senha e digite EXCLUIR.</p>}
      >
        <div className="frame frame-parchment mt-3 flex flex-col gap-3">
          <FormField
            label="Senha atual"
            error={del.error instanceof ApiRequestError ? fieldErrors(del.error).password : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <PasswordInput
                id={id}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
              />
            )}
          </FormField>
          <FormField
            label="Digite EXCLUIR"
            error={del.error instanceof ApiRequestError ? fieldErrors(del.error).confirmation : undefined}
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                aria-describedby={describedBy}
                invalid={invalid}
                autoComplete="off"
              />
            )}
          </FormField>
          {del.error && !fieldErrors(del.error).password && !fieldErrors(del.error).confirmation ? (
            <p role="alert" className="font-semibold text-ruby-dark">
              {errorMessage(del.error)}
            </p>
          ) : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}

function AiTab() {
  return (
    <div className="flex flex-col gap-2">
      <p>
        A inteligência artificial operacional do Concurso Legacy será o <strong>Gemini API</strong>, executado
        exclusivamente no servidor. Nenhuma chave de API é exibida ou armazenada no navegador.
      </p>
      <p className="text-ink-soft">
        Consumo, limites e histórico de processamento serão exibidos aqui a partir da versão 0.2 (Arquivo
        Real).
      </p>
      <StatusBadge tone="future" className="self-start">
        Indisponível nesta versão
      </StatusBadge>
    </div>
  );
}

/** T78 — Configurações: perfil, disponibilidade, interface/acessibilidade, privacidade e IA. */
export function SettingsPage() {
  useDocumentTitle('Configurações');
  const profile = useProfile();
  const [tab, setTab] = useState('perfil');
  return (
    <>
      <PageHeader
        icon="gear"
        title="Configurações"
        subtitle="Perfil, rotina, acessibilidade e privacidade."
        breadcrumb={[{ label: 'Central', to: '/app' }, { label: 'Configurações' }]}
      />
      <ParchmentCard>
        {profile.isLoading ? (
          <LoadingState />
        ) : profile.isError || !profile.data ? (
          <ErrorState message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />
        ) : (
          <Tabs
            label="Seções de configuração"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'perfil', label: 'Perfil', icon: 'user', content: <ProfileTab p={profile.data} /> },
              {
                id: 'disponibilidade',
                label: 'Disponibilidade',
                icon: 'hourglass',
                content: <AvailabilityTab p={profile.data} />,
              },
              {
                id: 'interface',
                label: 'Interface',
                icon: 'eye',
                content: <InterfaceTab p={profile.data} />,
              },
              { id: 'privacidade', label: 'Privacidade e conta', icon: 'shield', content: <PrivacyTab /> },
              { id: 'ia', label: 'IA', icon: 'wizard', content: <AiTab /> },
            ]}
          />
        )}
      </ParchmentCard>
    </>
  );
}
