import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react';
import { Modal } from '@/components/ui/Overlay';
import { PixelButton } from '@/components/ui/Button';
import { cropToBlob, loadImage } from '@/lib/photo';
import { centered, clamp, MAX_ZOOM, toSourceRect, zoomAt, type CropState } from './cropMath';

const VIEW = 288;

/**
 * Ajuste do retrato: arraste para enquadrar, use o zoom (controle, roda do mouse ou teclas + / −)
 * e as setas para mover. A prévia mostra exatamente como a foto aparece no jogo.
 */
export function PhotoCropper({
  file,
  onCancel,
  onConfirm,
  saving,
}: {
  file: File;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
  saving: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [st, setSt] = useState<CropState>({ zoom: 1, x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; st: CropState } | null>(null);

  // A URL temporária nasce e morre no mesmo efeito (seguro no modo estrito do React).
  useEffect(() => {
    let alive = true;
    const u = URL.createObjectURL(file);
    const loading = loadImage(u)
      .then((i) => {
        if (!alive) return;
        setUrl(u);
        setImg(i);
        setSt(centered(i.naturalWidth, i.naturalHeight, VIEW));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
      // Revoga só depois que o carregamento termina (evita erro de recurso no modo estrito).
      void loading.finally(() => URL.revokeObjectURL(u));
    };
  }, [file]);

  const w = img?.naturalWidth ?? 1;
  const h = img?.naturalHeight ?? 1;
  const scale = (VIEW / Math.min(w, h)) * st.zoom;
  const update = (next: CropState) => setSt(clamp(next, w, h, VIEW));

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, st };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    update({ ...d.st, x: d.st.x + e.clientX - d.x, y: d.st.y + e.clientY - d.y });
  };
  const endDrag = () => (drag.current = null);
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setSt((cur) =>
      zoomAt(
        cur,
        cur.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1),
        w,
        h,
        VIEW,
        e.clientX - r.left,
        e.clientY - r.top,
      ),
    );
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 24 : 8;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key]!;
      update({ ...st, x: st.x + dx, y: st.y + dy });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setSt(zoomAt(st, st.zoom + 0.1, w, h, VIEW));
    } else if (e.key === '-') {
      e.preventDefault();
      setSt(zoomAt(st, st.zoom - 0.1, w, h, VIEW));
    }
  };

  const confirm = async () => {
    if (!img) return;
    setBusy(true);
    try {
      onConfirm(await cropToBlob(img, toSourceRect(st, w, h, VIEW)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const layer = (size: number) => {
    const k = size / VIEW;
    return (
      <img
        src={url ?? undefined}
        alt=""
        draggable={false}
        className="pointer-events-none absolute top-0 left-0 max-w-none select-none"
        style={{
          width: w * scale * k,
          height: h * scale * k,
          transform: `translate(${st.x * k}px, ${st.y * k}px)`,
        }}
      />
    );
  };

  return (
    <Modal
      open
      onClose={onCancel}
      title="Ajustar retrato"
      footer={
        <>
          <PixelButton variant="ghost" onClick={onCancel} disabled={saving || busy}>
            Cancelar
          </PixelButton>
          <PixelButton icon="check" onClick={confirm} loading={saving || busy} disabled={!img}>
            Salvar retrato
          </PixelButton>
        </>
      }
    >
      {error ? (
        <p role="alert" className="font-semibold text-ruby">
          {error}
        </p>
      ) : (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center gap-2">
            <div
              role="application"
              tabIndex={0}
              aria-label="Área de recorte. Arraste ou use as setas para mover; + e − para zoom."
              className="relative cursor-grab touch-none overflow-hidden border-4 border-gold bg-night shadow-[0_0_0_2px_var(--color-outline)] outline-none focus-visible:ring-4 focus-visible:ring-blue active:cursor-grabbing"
              style={{ width: VIEW, height: VIEW }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onWheel={onWheel}
              onKeyDown={onKey}
            >
              {img ? layer(VIEW) : <p className="p-4 text-center text-muted">Carregando imagem…</p>}
              {/* grade dos terços para ajudar no enquadramento */}
              <div
                className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
                aria-hidden="true"
              >
                {Array.from({ length: 9 }, (_, i) => (
                  <span key={i} className="border border-parchment/25" />
                ))}
              </div>
            </div>
            <label className="flex w-full items-center gap-2 text-sm font-semibold">
              <span aria-hidden="true">−</span>
              <span className="sr-only">Zoom</span>
              <input
                type="range"
                min={1}
                max={MAX_ZOOM}
                step={0.01}
                value={st.zoom}
                onChange={(e) => setSt(zoomAt(st, Number(e.target.value), w, h, VIEW))}
                className="flex-1 accent-[var(--color-gold)]"
              />
              <span aria-hidden="true">+</span>
            </label>
            <PixelButton
              size="sm"
              variant="ghost"
              icon="cycle"
              onClick={() => img && setSt(centered(w, h, VIEW))}
            >
              Centralizar
            </PixelButton>
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="font-display text-sm text-gold">Como fica no jogo</p>
            <div className="frame frame-sm frame-gold p-0">
              <div className="relative overflow-hidden" style={{ width: 120, height: 120 }}>
                {img ? layer(120) : null}
              </div>
            </div>
            <div className="relative overflow-hidden border-2 border-gold" style={{ width: 56, height: 56 }}>
              {img ? layer(56) : null}
            </div>
            <p className="max-w-[160px] text-xs text-muted">
              Arraste a foto e ajuste o zoom até o rosto preencher o quadro.
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}
