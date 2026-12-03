import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ProfileDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { preparePhoto, uploadPhoto } from '@/lib/photo';
import { PixelButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { useToast } from '@/components/ui/Feedback';

/** Envio de foto: escolha → recorte quadrado com zoom → prévia → salvar. */
export function PhotoUploader({ hasPhoto }: { hasPhoto: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1);
  const [prepared, setPrepared] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    preparePhoto(file, zoom)
      .then((blob) => {
        if (cancelled) return;
        setPrepared((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return { blob, url: URL.createObjectURL(blob) };
        });
        setError(null);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [file, zoom]);

  const done = (p: ProfileDto, msg: string) => {
    qc.setQueryData(keys.profile, p);
    qc.invalidateQueries({ queryKey: keys.dashboard });
    toast.push('success', msg);
  };
  const save = useMutation({
    mutationFn: () => uploadPhoto(prepared!.blob),
    onSuccess: (p) => {
      done(p, 'Foto salva e exibida no seu retrato.');
      setFile(null);
      setPrepared(null);
    },
    onError: (e) => setError(errorMessage(e)),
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
          setZoom(1);
          setFile(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      {prepared ? (
        <div className="flex flex-wrap items-center gap-3 border-2 border-parchment-3 bg-[#fbf3de] p-2">
          <img src={prepared.url} alt="Prévia da foto recortada" width={96} height={96} className="h-24 w-24 border-2 border-outline object-cover" />
          <div className="flex flex-1 flex-col gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-ink">
              Zoom
              <input type="range" min={1} max={2.5} step={0.25} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="flex-1 accent-[var(--color-gold-dark)]" />
            </label>
            <div className="flex flex-wrap gap-2">
              <PixelButton size="sm" icon="check" onClick={() => save.mutate()} loading={save.isPending}>
                Salvar foto
              </PixelButton>
              <PixelButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  URL.revokeObjectURL(prepared.url);
                  setPrepared(null);
                  setFile(null);
                }}
              >
                Cancelar
              </PixelButton>
            </div>
          </div>
        </div>
      ) : (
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
      )}
      <p className="text-xs text-ink-soft">PNG, JPEG ou WebP. A imagem é recortada em quadrado e reduzida no seu navegador; metadados como localização não são enviados.</p>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-ruby-dark">
          {error}
        </p>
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
