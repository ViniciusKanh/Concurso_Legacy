/**
 * Estúdio do Mestre (D025): aparência (editor do herói com prévia andando), personalidade (textos da
 * persona, falas do salão) e modo de ensino (nível, método e tamanho — mudam a instrução enviada ao modelo).
 * Nada aqui chama a IA.
 */
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TutorDto } from '@shared/api';
import type { AvatarConfig } from '@shared/domain/avatar';
import {
  TEACHING_LENGTHS,
  TEACHING_LEVELS,
  TEACHING_METHODS,
  TUTOR_EPITHET_MAX,
  TUTOR_NAME_MAX,
  type TeachingPrefs,
} from '@shared/schemas/tutor';
import { api, errorMessage, fieldErrors } from '@/lib/api';
import { useMotionAllowed } from '@/lib/tutors';
import { Modal } from '@/components/ui/Overlay';
import { PixelButton } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Feedback';
import { RealmTabs } from '@/components/ui/Realm';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { AvatarEditor } from '@/features/profile/AvatarEditor';

type Tab = 'aparencia' | 'personalidade' | 'ensino';

/** Prévia do Mestre andando (quadros de caminhada), parada com movimento reduzido. */
function WalkingPreview({ avatar }: { avatar: AvatarConfig }) {
  const motion = useMotionAllowed();
  const [f, setF] = useState(0);
  useEffect(() => {
    if (!motion) return;
    const id = window.setInterval(() => setF((x) => (x + 1) % 4), 200);
    return () => window.clearInterval(id);
  }, [motion]);
  const frame = ([1, 0, 2, 0] as const)[f]!;
  return (
    <span className="flex h-[92px] w-[80px] items-end justify-center border-[3px] border-gold bg-[#2a2f4d]">
      <HeroSprite avatar={avatar} scale={2} frame={frame} title="Prévia do Mestre andando" />
    </span>
  );
}

function Radio<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string;
  legend: string;
  options: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-bold text-ink">{legend}</legend>
      {(Object.keys(options) as T[]).map((k) => (
        <label
          key={k}
          className="flex min-h-[40px] cursor-pointer items-center gap-2 border-2 border-parchment-3 bg-paper-soft px-2 text-ink has-[:checked]:border-violet-dark has-[:checked]:bg-[#e9e0f7] has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-gold"
        >
          <input
            type="radio"
            className="sr-only"
            name={name}
            value={k}
            checked={value === k}
            onChange={() => onChange(k)}
          />
          <span aria-hidden="true" className="font-display text-violet-dark">
            {value === k ? '◆' : '◇'}
          </span>
          {options[k]}
        </label>
      ))}
    </fieldset>
  );
}

export function TutorEditor({ tutor, onClose }: { tutor: TutorDto | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('aparencia');
  // A página remonta o estúdio por Mestre (key): o formulário nasce com os valores atuais.
  const [name, setName] = useState(tutor?.name ?? '');
  const [epithet, setEpithet] = useState(tutor?.epithet ?? '');
  const [avatar, setAvatar] = useState<AvatarConfig | null>(tutor?.avatar ?? null);
  const [persona, setPersona] = useState(() => ({
    temperament: tutor?.persona.temperament ?? '',
    catchphrase: tutor?.persona.catchphrase ?? '',
    greeting: tutor?.persona.greeting ?? '',
    bio: tutor?.persona.bio ?? '',
    teachingStyle: tutor?.persona.teachingStyle ?? '',
    lines: (tutor?.persona.ambientLines ?? []).join('\n'),
  }));
  const [teaching, setTeaching] = useState<TeachingPrefs | null>(tutor?.teaching ?? null);

  const save = useMutation({
    mutationFn: () =>
      api<TutorDto>(`/api/tutors/${tutor!.id}`, {
        method: 'PATCH',
        body: {
          name,
          epithet,
          ...(avatar ? { avatar } : {}),
          persona: {
            temperament: persona.temperament,
            catchphrase: persona.catchphrase,
            greeting: persona.greeting,
            bio: persona.bio,
            teachingStyle: persona.teachingStyle,
            ambientLines: persona.lines
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean),
          },
          ...(teaching ? { teaching } : {}),
        },
      }),
    onSuccess: (t) => {
      toast.push('success', `${t.name} foi atualizado.`);
      void qc.invalidateQueries({ queryKey: ['tutors'] });
      onClose();
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const errs = fieldErrors(save.error);
  const err = (k: string) => Object.entries(errs).find(([f]) => f === k || f.startsWith(`persona.${k}`))?.[1];

  if (!tutor || !avatar || !teaching) return null;
  const P = (k: keyof typeof persona) => ({
    value: persona[k],
    onChange: (e: { target: { value: string } }) => setPersona((p) => ({ ...p, [k]: e.target.value })),
  });

  return (
    <Modal
      open={!!tutor}
      onClose={onClose}
      title={`Estúdio do Mestre — ${tutor.name}`}
      size="lg"
      footer={
        <>
          <PixelButton variant="ghost" onClick={onClose}>
            Cancelar
          </PixelButton>
          <PixelButton variant="gold" icon="check" loading={save.isPending} onClick={() => save.mutate()}>
            Salvar Mestre
          </PixelButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <WalkingPreview avatar={avatar} />
          <div className="min-w-0 text-sm">
            <p className="font-display text-lg font-bold text-gold">{name || tutor.name}</p>
            <p>{epithet}</p>
            <p className="text-muted">
              Vínculo {tutor.bond.level}/5 · {tutor.bond.duelsWon} duelo(s) vencido(s) de{' '}
              {tutor.bond.duelsPlayed}
            </p>
          </div>
        </div>
        <RealmTabs<Tab>
          label="Seções do estúdio"
          value={tab}
          onChange={setTab}
          items={[
            { id: 'aparencia', label: 'Aparência', icon: 'helmet' },
            { id: 'personalidade', label: 'Personalidade', icon: 'heart' },
            { id: 'ensino', label: 'Modo de ensino', icon: 'cap' },
          ]}
        />

        {tab === 'aparencia' ? (
          <>
            <div className="frame frame-parchment grid gap-3 sm:grid-cols-2">
              <FormField label="Nome" error={err('name')}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    value={name}
                    maxLength={TUTOR_NAME_MAX}
                    onChange={(e) => setName(e.target.value)}
                  />
                )}
              </FormField>
              <FormField label="Título" error={err('epithet')}>
                {({ id, describedBy, invalid }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    invalid={invalid}
                    value={epithet}
                    maxLength={TUTOR_EPITHET_MAX}
                    onChange={(e) => setEpithet(e.target.value)}
                  />
                )}
              </FormField>
            </div>
            <AvatarEditor value={avatar} onChange={setAvatar} />
          </>
        ) : null}

        {tab === 'personalidade' ? (
          <div className="frame frame-parchment grid gap-3 sm:grid-cols-2">
            <FormField label="Temperamento" error={err('temperament')}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  maxLength={100}
                  {...P('temperament')}
                />
              )}
            </FormField>
            <FormField label="Bordão" error={err('catchphrase')}>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  maxLength={140}
                  {...P('catchphrase')}
                />
              )}
            </FormField>
            <FormField label="Saudação" error={err('greeting')} className="sm:col-span-2">
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  aria-describedby={describedBy}
                  invalid={invalid}
                  maxLength={260}
                  {...P('greeting')}
                />
              )}
            </FormField>
            <FormField label="Biografia" error={err('bio')} className="sm:col-span-2">
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  rows={3}
                  maxLength={400}
                  className="pixel-input"
                  {...P('bio')}
                />
              )}
            </FormField>
            <FormField label="Como ensina" error={err('teachingStyle')} className="sm:col-span-2">
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  rows={2}
                  maxLength={260}
                  className="pixel-input"
                  {...P('teachingStyle')}
                />
              )}
            </FormField>
            <FormField
              label="Falas no salão"
              hint="Uma por linha (2 a 8, até 110 caracteres). Os Mestres usam essas falas quando se encontram."
              error={err('ambientLines')}
              className="sm:col-span-2"
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  rows={5}
                  className="pixel-input"
                  {...P('lines')}
                />
              )}
            </FormField>
          </div>
        ) : null}

        {tab === 'ensino' ? (
          <div className="frame frame-parchment flex flex-col gap-3">
            <p className="text-sm text-ink-soft">
              Estas escolhas entram na instrução enviada à Gemini sempre que você conversar ou duelar com este
              Mestre.
            </p>
            <div className="grid gap-3 md:grid-cols-3">
              <Radio
                name="nivel"
                legend="Nível"
                options={TEACHING_LEVELS}
                value={teaching.level}
                onChange={(level) => setTeaching({ ...teaching, level })}
              />
              <Radio
                name="metodo"
                legend="Método"
                options={TEACHING_METHODS}
                value={teaching.method}
                onChange={(method) => setTeaching({ ...teaching, method })}
              />
              <Radio
                name="tamanho"
                legend="Tamanho das respostas"
                options={TEACHING_LENGTHS}
                value={teaching.length}
                onChange={(length) => setTeaching({ ...teaching, length })}
              />
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
