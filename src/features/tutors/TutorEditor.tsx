/** Personalização de um Mestre (cosmética, sem IA): nome, título e aparência no editor do herói. */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TutorDto } from '@shared/api';
import type { AvatarConfig } from '@shared/domain/avatar';
import { TUTOR_EPITHET_MAX, TUTOR_NAME_MAX } from '@shared/schemas/tutor';
import { api, errorMessage, fieldErrors } from '@/lib/api';
import { Modal } from '@/components/ui/Overlay';
import { PixelButton } from '@/components/ui/Button';
import { FormField, Input } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Feedback';
import { AvatarEditor } from '@/features/profile/AvatarEditor';

export function TutorEditor({ tutor, onClose }: { tutor: TutorDto | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  // A página remonta o editor por Mestre (key): o formulário nasce com os valores atuais.
  const [name, setName] = useState(tutor?.name ?? '');
  const [epithet, setEpithet] = useState(tutor?.epithet ?? '');
  const [avatar, setAvatar] = useState<AvatarConfig | null>(tutor?.avatar ?? null);

  const save = useMutation({
    mutationFn: () =>
      api<TutorDto>(`/api/tutors/${tutor!.id}`, {
        method: 'PATCH',
        body: { name, epithet, ...(avatar ? { avatar } : {}) },
      }),
    onSuccess: (t) => {
      toast.push('success', `${t.name} foi atualizado.`);
      void qc.invalidateQueries({ queryKey: ['tutors'] });
      onClose();
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const errs = fieldErrors(save.error);

  if (!tutor || !avatar) return null;
  return (
    <Modal
      open={!!tutor}
      onClose={onClose}
      title={`Personalizar ${tutor.name}`}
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
        <div className="frame frame-parchment grid gap-3 sm:grid-cols-2">
          <FormField label="Nome" error={errs.name}>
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
          <FormField label="Título" error={errs.epithet}>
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
        <p className="text-xs text-muted">
          A aparência é só cosmética. A personalidade e o jeito de ensinar continuam os mesmos.
        </p>
      </div>
    </Modal>
  );
}
