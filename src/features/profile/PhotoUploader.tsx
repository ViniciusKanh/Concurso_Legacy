import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ProfileDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { uploadPhoto, validatePhotoFile } from '@/lib/photo';
import { PixelButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { useToast } from '@/components/ui/Feedback';
import { PhotoCropper } from './PhotoCropper';

/** Envio de foto: escolha → ajuste (arrastar/zoom) → salvar. */
export function PhotoUploader({ hasPhoto }: { hasPhoto: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const done = (p: ProfileDto, msg: string) => {
    qc.setQueryData(keys.profile, p);
    void qc.invalidateQueries({ queryKey: keys.dashboard });
    toast.push('success', msg);
  };
  const save = useMutation({
    mutationFn: (blob: Blob) => uploadPhoto(blob),
    onSuccess: (p) => {
      done(p, 'Retrato salvo e exibido no jogo.');
      setFile(null);
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => api<ProfileDto>('/api/profile/photo', { method: 'DELETE' }),
    onSuccess: (p) => {
      setConfirm(false);
      done(p, 'Foto removida. Seu avatar voltou ao retrato.');
    },
  });

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label="Escolher foto"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          e.target.value = '';
          if (!f) return;
          try {
            validatePhotoFile(f);
            setError(null);
            setFile(f);
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
      <div className="flex flex-wrap gap-2">
        <PixelButton size="sm" variant="secondary" icon="user" onClick={() => input.current?.click()}>
          {hasPhoto ? 'Trocar foto' : 'Enviar foto'}
        </PixelButton>
        {hasPhoto ? (
          <PixelButton size="sm" variant="ghost" onClick={() => setConfirm(true)}>
            Remover foto
          </PixelButton>
        ) : null}
      </div>
      <p className="text-xs text-ink-soft">
        PNG, JPEG ou WebP. Você enquadra a foto antes de salvar; ela é reduzida no seu navegador e metadados
        como localização não são enviados.
      </p>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-ruby-dark">
          {error}
        </p>
      ) : null}
      {file ? (
        <PhotoCropper
          file={file}
          saving={save.isPending}
          onCancel={() => setFile(null)}
          onConfirm={(b) => save.mutate(b)}
        />
      ) : null}
      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Remover foto?"
        confirmLabel="Remover"
        description={<p>A foto será apagada e o seu avatar voltará a ser exibido.</p>}
      />
    </div>
  );
}
