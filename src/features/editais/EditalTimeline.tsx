import type { EditalStatus } from '@shared/api';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';

const STEPS: Array<{ key: string; label: string; icon: IconName }> = [
  { key: 'upload', label: 'Envio', icon: 'scroll' },
  { key: 'validate', label: 'Validação', icon: 'shield' },
  { key: 'extract', label: 'Leitura IA', icon: 'wizard' },
  { key: 'review', label: 'Conferência', icon: 'eye' },
  { key: 'approved', label: 'Aprovado', icon: 'check' },
];

/** Índice da etapa atual e se ela falhou, a partir do estado persistido (sem progresso simulado). */
function position(status: EditalStatus): { current: number; failed: boolean } {
  switch (status) {
    case 'uploading':
      return { current: 0, failed: false };
    case 'ready':
      return { current: 2, failed: false };
    case 'extracting':
      return { current: 2, failed: false };
    case 'failed':
      return { current: 2, failed: true };
    case 'review':
      return { current: 3, failed: false };
    case 'approved':
      return { current: 5, failed: false };
    case 'canceled':
      return { current: -1, failed: true };
  }
}

/** Linha do tempo do processamento (JobTimeline): etapas concluídas, atual e pendentes. */
export function EditalTimeline({
  status,
  compact,
  onDark,
}: {
  status: EditalStatus;
  compact?: boolean;
  onDark?: boolean;
}) {
  const { current, failed } = position(status);
  return (
    <ol className="flex items-start" aria-label="Etapas do processamento">
      {STEPS.map((s, i) => {
        const done = i < current;
        const isCurrent = i === current;
        const state = done
          ? 'concluída'
          : isCurrent
            ? failed
              ? 'com falha'
              : status === 'extracting'
                ? 'em andamento'
                : 'aguardando você'
            : 'pendente';
        return (
          <li key={s.key} className="relative flex flex-1 flex-col items-center gap-1 text-center">
            {i > 0 ? (
              <span
                className={cn(
                  'absolute top-[15px] right-1/2 -z-0 h-1 w-full',
                  done || isCurrent ? 'bg-emerald' : 'bg-surface-3',
                )}
                aria-hidden="true"
              />
            ) : null}
            <span
              className={cn(
                'relative z-10 flex h-8 w-8 items-center justify-center border-2 border-outline',
                done ? 'bg-emerald' : isCurrent ? (failed ? 'bg-ruby' : 'bg-gold') : 'bg-surface-2',
                isCurrent && status === 'extracting' && 'animate-pulse motion-reduce:animate-none',
              )}
            >
              <PixelIcon name={done ? 'check' : failed && isCurrent ? 'warning' : s.icon} size={18} />
            </span>
            {!compact ? (
              <span
                className={cn(
                  'text-[0.7rem] leading-tight font-semibold',
                  onDark
                    ? isCurrent
                      ? 'text-gold'
                      : 'text-muted'
                    : isCurrent
                      ? 'text-ink'
                      : 'text-ink-soft',
                )}
              >
                {s.label}
              </span>
            ) : null}
            <span className="sr-only">
              {s.label}: {state}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
