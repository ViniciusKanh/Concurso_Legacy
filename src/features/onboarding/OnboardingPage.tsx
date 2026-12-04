import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_AVATAR,
  EDUCATION,
  EXPERIENCE,
  GOALS,
  INTEREST_AREAS,
  availabilitySchema,
  type AvatarConfig,
} from '@shared/schemas/profile';
import type { ProfileDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys, useProfile } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelScene } from '@/components/pixel/PixelScene';
import { HeroSprite, OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { PixelButton } from '@/components/ui/Button';
import { FormField, Input, Select } from '@/components/ui/Form';
import { ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { AvailabilityEditor, formatMinutes } from '@/features/profile/AvailabilityEditor';
import { AvatarEditor } from '@/features/profile/AvatarEditor';
import { ChoiceGrid } from '@/features/profile/ChoiceGrid';
import { BR_TIMEZONES } from '@/features/profile/timezones';
import { cn } from '@/lib/cn';

type Education = keyof typeof EDUCATION;
type Experience = keyof typeof EXPERIENCE;
type Interest = keyof typeof INTEREST_AREAS;
type Goal = keyof typeof GOALS;

const STEPS = [
  'Boas-vindas',
  'Perfil',
  'Formação',
  'Áreas',
  'Disponibilidade',
  'Objetivos',
  'Herói',
  'Conclusão',
] as const;
const ORACLE_LINES = [
  'Saudações, viajante! Sou o Oráculo. Antes da jornada, preciso conhecer você.',
  'Como devo chamá-lo? E em qual fuso horário você estuda?',
  'Conte-me sobre sua formação e sua experiência com concursos.',
  'Quais áreas do serviço público despertam sua ambição?',
  'Quanto tempo você pode dedicar a cada dia? Seja realista: o descanso também faz parte da jornada.',
  'Qual é o grande objetivo da sua campanha?',
  'Personalize seu herói, se desejar. Você pode mudar isso depois.',
  'Tudo pronto! Seu concurso pode ser cadastrado agora ou quando você preferir.',
];

interface Draft {
  displayName: string;
  timezone: string;
  education: Education | null;
  experience: Experience | null;
  interests: Interest[];
  minutes: number[];
  goal: Goal | null;
  goalNote: string;
  avatar: AvatarConfig;
}

function fromProfile(p: ProfileDto): Draft {
  return {
    displayName: p.displayName,
    timezone: p.timezone,
    education: (p.education as Education) ?? null,
    experience: (p.experience as Experience) ?? null,
    interests: p.interests as Interest[],
    minutes: p.availability?.minutesByWeekday ?? [0, 120, 120, 120, 120, 120, 60],
    goal: (p.goal as Goal) ?? null,
    goalNote: p.goalNote ?? '',
    avatar: (p.avatar as AvatarConfig) ?? DEFAULT_AVATAR,
  };
}

export function OnboardingPage() {
  useDocumentTitle('Diagnóstico inicial');
  const profile = useProfile();
  if (profile.isLoading)
    return (
      <Shell>
        <LoadingState label="O Oráculo está consultando os pergaminhos…" />
      </Shell>
    );
  if (profile.isError || !profile.data)
    return (
      <Shell>
        <ErrorState message={errorMessage(profile.error)} onRetry={() => profile.refetch()} />
      </Shell>
    );
  return <OnboardingFlow initial={fromProfile(profile.data)} />;
}

function OnboardingFlow({ initial }: { initial: Draft }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(initial);
  const [error, setError] = useState<string | undefined>();

  const save = useMutation({
    mutationFn: async (s: number) => {
      const d = draft;
      if (s === 1)
        await api('/api/profile', {
          method: 'PATCH',
          body: { displayName: d.displayName, timezone: d.timezone },
        });
      if (s === 2)
        await api('/api/profile', {
          method: 'PATCH',
          body: { education: d.education, experience: d.experience },
        });
      if (s === 3) await api('/api/profile', { method: 'PATCH', body: { interests: d.interests } });
      if (s === 4)
        await api('/api/profile/availability', { method: 'PUT', body: { minutesByWeekday: d.minutes } });
      if (s === 5)
        await api('/api/profile', {
          method: 'PATCH',
          body: { goal: d.goal, goalNote: d.goalNote.trim() || null },
        });
      if (s === 6) await api('/api/profile/avatar', { method: 'PUT', body: d.avatar });
      if (s === 7) await api('/api/onboarding/complete', { method: 'POST' });
    },
  });

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const validate = (): string | undefined => {
    if (step === 1 && draft.displayName.trim().length < 2)
      return 'Informe um nome com pelo menos 2 caracteres.';
    if (step === 2 && (!draft.education || !draft.experience))
      return 'Escolha sua formação e sua experiência.';
    if (step === 3 && draft.interests.length === 0) return 'Escolha ao menos uma área.';
    if (step === 3 && draft.interests.length > 6) return 'Escolha até 6 áreas.';
    if (step === 4 && !availabilitySchema.safeParse({ minutesByWeekday: draft.minutes }).success)
      return 'Disponibilidade inválida.';
    if (step === 4 && draft.minutes.every((m) => m === 0))
      return 'Reserve ao menos um período de estudo na semana.';
    if (step === 5 && !draft.goal) return 'Escolha seu objetivo principal.';
    return undefined;
  };

  const next = async (skipAvatar = false) => {
    const v = validate();
    if (v) return setError(v);
    setError(undefined);
    try {
      if (!(step === 6 && skipAvatar)) await save.mutateAsync(step);
      if (step === STEPS.length - 1) {
        await qc.invalidateQueries({ queryKey: keys.session });
        await qc.invalidateQueries({ queryKey: keys.profile });
        await qc.invalidateQueries({ queryKey: keys.dashboard });
        toast.push('success', 'Diagnóstico concluído. Bem-vindo à Central da Jornada!');
        navigate('/app', { replace: true });
        return;
      }
      setStep((s) => s + 1);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const total = draft.minutes.reduce((a, b) => a + b, 0);

  return (
    <Shell>
      <div className="frame frame-parchment w-full max-w-[860px]">
        {/* Progresso das etapas (missão do diagnóstico) */}
        <ol className="mb-3 flex flex-wrap items-center gap-1" aria-label="Etapas do diagnóstico">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-1">
              <span
                className={cn(
                  'flex h-8 min-w-8 items-center justify-center border-2 border-outline px-1 font-display text-sm font-bold',
                  i < step
                    ? 'bg-emerald text-ink'
                    : i === step
                      ? 'bg-gold text-ink'
                      : 'bg-parchment-2 text-ink-soft',
                )}
                aria-current={i === step ? 'step' : undefined}
              >
                {i < step ? <PixelIcon name="check" size={16} label="concluída" /> : i + 1}
              </span>
              <span
                className={cn(
                  'hidden text-xs font-semibold md:inline',
                  i === step ? 'text-ink' : 'text-ink-soft',
                )}
              >
                {s}
              </span>
            </li>
          ))}
        </ol>
        <div className="mb-4 flex items-start gap-3">
          <div className="decor shrink-0">
            <OracleSprite scale={3} />
          </div>
          <div className="relative flex-1 border-2 border-ink bg-paper-soft p-3 shadow-[3px_3px_0_var(--color-outline)]">
            <h1 className="text-xl font-bold text-violet-dark sm:text-2xl">
              Etapa {step + 1} de {STEPS.length}: {STEPS[step]}
            </h1>
            <p className="text-ink">{ORACLE_LINES[step]}</p>
          </div>
        </div>

        <div className="min-h-[240px]">
          {step === 0 ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <HeroSprite avatar={draft.avatar} scale={6} />
              <p className="max-w-lg text-lg">
                Olá, <strong>{draft.displayName}</strong>! Em poucos passos vamos registrar seu perfil, sua
                disponibilidade e seus objetivos. Tudo pode ser alterado depois em Configurações.
              </p>
            </div>
          ) : null}
          {step === 1 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Nome do herói" required>
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    value={draft.displayName}
                    maxLength={60}
                    onChange={(e) => set('displayName', e.target.value)}
                    aria-describedby={describedBy}
                  />
                )}
              </FormField>
              <FormField label="Fuso horário" hint="Usado para calcular sua agenda e os dias até a prova.">
                {({ id, describedBy }) => (
                  <Select
                    id={id}
                    value={draft.timezone}
                    onChange={(e) => set('timezone', e.target.value)}
                    aria-describedby={describedBy}
                  >
                    {BR_TIMEZONES.map(([tz, label]) => (
                      <option key={tz} value={tz}>
                        {label}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            </div>
          ) : null}
          {step === 2 ? (
            <div className="flex flex-col gap-4">
              <ChoiceGrid
                legend="Formação"
                options={EDUCATION}
                value={draft.education ? [draft.education] : []}
                onChange={(v) => set('education', v[0] ?? null)}
              />
              <ChoiceGrid
                legend="Experiência com concursos"
                options={EXPERIENCE}
                value={draft.experience ? [draft.experience] : []}
                onChange={(v) => set('experience', v[0] ?? null)}
              />
            </div>
          ) : null}
          {step === 3 ? (
            <ChoiceGrid
              legend="Áreas de interesse (até 6)"
              options={INTEREST_AREAS}
              value={draft.interests}
              onChange={(v) => set('interests', v)}
              multiple
              columns={3}
            />
          ) : null}
          {step === 4 ? (
            <AvailabilityEditor value={draft.minutes} onChange={(v) => set('minutes', v)} />
          ) : null}
          {step === 5 ? (
            <div className="flex flex-col gap-3">
              <ChoiceGrid
                legend="Objetivo principal"
                options={GOALS}
                value={draft.goal ? [draft.goal] : []}
                onChange={(v) => set('goal', v[0] ?? null)}
              />
              <FormField
                label="Quer detalhar? (opcional)"
                hint="Ex.: carreira dos sonhos, cidade, prazo pessoal."
              >
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    value={draft.goalNote}
                    maxLength={200}
                    onChange={(e) => set('goalNote', e.target.value)}
                    aria-describedby={describedBy}
                  />
                )}
              </FormField>
            </div>
          ) : null}
          {step === 6 ? <AvatarEditor value={draft.avatar} onChange={(v) => set('avatar', v)} /> : null}
          {step === 7 ? (
            <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
              <div className="frame frame-gold mx-auto flex h-[180px] w-[160px] items-end justify-center bg-surface">
                <HeroSprite avatar={draft.avatar} scale={6} />
              </div>
              <dl className="grid gap-1 text-ink">
                <div className="flex gap-2">
                  <dt className="font-bold">Herói:</dt>
                  <dd>{draft.displayName}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-bold">Formação:</dt>
                  <dd>{draft.education ? EDUCATION[draft.education] : '—'}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-bold">Experiência:</dt>
                  <dd>{draft.experience ? EXPERIENCE[draft.experience] : '—'}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-bold">Áreas:</dt>
                  <dd>{draft.interests.map((i) => INTEREST_AREAS[i]).join(', ')}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-bold">Disponibilidade:</dt>
                  <dd>{formatMinutes(total)} por semana</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="font-bold">Objetivo:</dt>
                  <dd>{draft.goal ? GOALS[draft.goal] : '—'}</dd>
                </div>
                <p className="mt-2 text-sm text-ink-soft">
                  Seu nível começa em 1 e o XP em 0: a experiência virá das aulas, questões e revisões que
                  você realizar.
                </p>
              </dl>
            </div>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="mt-3 border-2 border-ruby-dark bg-[#fbe1de] px-3 py-2 font-semibold text-ink"
          >
            {error}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t-2 border-parchment-3 pt-3">
          <PixelButton
            variant="ghost"
            icon="arrowleft"
            onClick={() => (step === 0 ? navigate('/app') : setStep((s) => s - 1))}
            disabled={save.isPending}
          >
            {step === 0 ? 'Fazer depois' : 'Voltar'}
          </PixelButton>
          <div className="flex flex-wrap gap-2">
            {step === 6 ? (
              <PixelButton variant="ghost" onClick={() => next(true)} disabled={save.isPending}>
                Pular personalização
              </PixelButton>
            ) : null}
            <PixelButton
              variant="primary"
              icon={step === STEPS.length - 1 ? 'castle' : 'arrowright'}
              onClick={() => next()}
              loading={save.isPending}
            >
              {step === STEPS.length - 1 ? 'Entrar na Central da Jornada' : 'Avançar'}
            </PixelButton>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-night px-2 py-6">
      <PixelScene className="absolute inset-0 h-full w-full" />
      <div className="absolute inset-0 bg-night/50" aria-hidden="true" />
      <main className="relative z-10 flex w-full justify-center">{children}</main>
    </div>
  );
}
