import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { PixelButton, type ButtonVariant } from './Button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  side?: 'center' | 'left' | 'right';
  /** Largura do diálogo central ('lg' para editores com pré-visualização). */
  size?: 'md' | 'lg';
  className?: string;
}

/** Usa <dialog> nativo: foco preso, Esc fecha, fundo inerte. */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  side = 'center',
  size = 'md',
  className,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="modal-title"
      className={cn(
        'm-0 max-h-[100dvh] bg-transparent p-0 text-parchment backdrop:bg-night-deep/80',
        side === 'center' && size === 'md' && 'm-auto w-[min(94vw,560px)]',
        side === 'center' && size === 'lg' && 'm-auto w-[min(96vw,940px)]',
        side === 'left' && 'h-[100dvh] w-[min(88vw,320px)]',
        side === 'right' && 'ml-auto h-[100dvh] w-[min(88vw,360px)]',
        className,
      )}
    >
      <div className={cn('frame frame-gold flex flex-col', side !== 'center' && 'h-full')}>
        <div className="flex items-center justify-between gap-2 border-b-2 border-outline/60 pb-2">
          <h2 id="modal-title" className="text-xl font-bold text-gold text-shadow-pixel">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-11 w-11 items-center justify-center hover:bg-surface-3"
          >
            <PixelIcon name="close" size={20} />
          </button>
        </div>
        <div className={cn('py-3', side !== 'center' && 'flex-1 overflow-y-auto')}>{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t-2 border-outline/60 pt-3">{footer}</div>
        ) : null}
      </div>
    </dialog>
  );
}

export function Drawer(props: Omit<ModalProps, 'side'> & { side?: 'left' | 'right' }) {
  return <Modal {...props} side={props.side ?? 'left'} />;
}

export function ConfirmDialog({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  variant = 'danger',
  loading,
  children,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  variant?: ButtonVariant;
  loading?: boolean;
  children?: ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <>
          <PixelButton variant="ghost" onClick={onCancel} disabled={loading}>
            Cancelar
          </PixelButton>
          <PixelButton variant={variant} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </PixelButton>
        </>
      }
    >
      <div className="text-parchment">{description}</div>
      {children}
    </Modal>
  );
}
