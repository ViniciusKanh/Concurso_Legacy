import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { PixelButton } from './Button';

export function EmptyState({
  icon = 'scroll',
  art,
  title,
  description,
  action,
  tone = 'dark',
  className,
}: {
  icon?: IconName;
  art?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  tone?: 'dark' | 'parchment';
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-2 py-4 text-center', className)}>
      {art ?? <PixelIcon name={icon} size={48} />}
      <p className={cn('font-display text-lg font-bold', tone === 'dark' ? 'text-gold' : 'text-ink')}>
        {title}
      </p>
      {description ? (
        <div className={cn('max-w-md text-sm', tone === 'dark' ? 'text-muted' : 'text-ink-soft')}>
          {description}
        </div>
      ) : null}
      {action}
    </div>
  );
}

export function ErrorState({
  title = 'Não foi possível carregar',
  message,
  onRetry,
  className,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn('flex flex-col items-center gap-3 py-4 text-center', className)}>
      <PixelIcon name="warning" size={40} />
      <p className="font-display text-lg font-bold text-ruby">{title}</p>
      {message ? <p className="max-w-md text-sm text-muted">{message}</p> : null}
      {onRetry ? (
        <PixelButton variant="ghost" icon="cycle" onClick={onRetry}>
          Tentar novamente
        </PixelButton>
      ) : null}
    </div>
  );
}

export function LoadingState({ label = 'Carregando…', className }: { label?: string; className?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('flex flex-col items-center gap-3 py-6 text-center', className)}
    >
      <PixelIcon name="hourglass" size={40} className="anim-float" />
      <p className="font-display text-gold">{label}</p>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse bg-surface-3/60', className)} />;
}

// ---------- Toasts ----------
type ToastTone = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
}
const ToastCtx = createContext<{ push: (tone: ToastTone, message: string) => void } | null>(null);

const TONE: Record<ToastTone, { icon: IconName; frame: string; label: string }> = {
  success: { icon: 'check', frame: 'frame-gold', label: 'Sucesso' },
  error: { icon: 'warning', frame: 'frame-gold', label: 'Erro' },
  info: { icon: 'info', frame: 'frame-stone', label: 'Aviso' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-3), { id, tone, message }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 5000);
    },
    [dismiss],
  );
  const value = useMemo(() => ({ push }), [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed right-3 bottom-20 z-[60] flex w-[min(92vw,380px)] flex-col gap-2 lg:bottom-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'frame frame-sm pointer-events-auto flex items-start gap-2 text-parchment',
              TONE[t.tone].frame,
            )}
            role={t.tone === 'error' ? 'alert' : 'status'}
          >
            <PixelIcon name={TONE[t.tone].icon} size={24} />
            <p className="flex-1 text-sm">
              <span className="sr-only">{TONE[t.tone].label}: </span>
              {t.message}
            </p>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Fechar aviso"
              className="-m-1 flex h-9 w-9 items-center justify-center hover:bg-surface-3"
            >
              <PixelIcon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast fora do ToastProvider');
  return ctx;
}
