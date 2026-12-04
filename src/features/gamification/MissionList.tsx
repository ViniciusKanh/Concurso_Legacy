import type { MissionDto, RewardDto } from '@shared/api';
import { api } from '@/lib/api';
import { rewardText, useAction } from '@/lib/academia';
import { PixelButton } from '@/components/ui/Button';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { Link } from 'react-router';

/** Lista de missões diárias com resgate idempotente no servidor. */
export function MissionList({ missions, compact }: { missions: MissionDto[]; compact?: boolean }) {
  const claim = useAction((code: string) => api<RewardDto>('/api/missions/claim', { body: { code } }), {
    success: (r) => rewardText(r) ?? 'Recompensa resgatada!',
  });
  return (
    <ul className="flex flex-col gap-1.5">
      {missions.map((m) => (
        <li
          key={m.code}
          className={cn(
            'flex items-center gap-2 border-[3px] px-2 py-1.5',
            m.claimed
              ? 'border-emerald-dark bg-[#cfe9d3]'
              : m.done
                ? 'border-gold-dark bg-gold/30'
                : m.available
                  ? 'border-parchment-3 bg-paper-soft'
                  : 'border-parchment-3 bg-[#e5dcc6] opacity-75',
          )}
        >
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center border-2 border-outline',
              m.claimed || m.done ? 'bg-emerald' : 'bg-parchment',
            )}
          >
            {m.claimed || m.done ? <PixelIcon name="check" size={20} /> : null}
          </span>
          <PixelIcon name={m.icon} size={26} />
          <div className="min-w-0 flex-1">
            <Link
              to={m.href}
              className={cn(
                'block font-semibold hover:underline',
                compact ? 'line-clamp-2 text-sm leading-tight' : 'truncate',
              )}
            >
              {m.title}
            </Link>
            {!compact ? (
              <p className="text-xs text-ink-soft">
                {m.available ? m.description : 'Ainda indisponível: ' + m.description}
              </p>
            ) : null}
            <span
              className="pixel-bar mt-0.5 block h-2"
              role="img"
              aria-label={`Progresso: ${m.progress} de ${m.goal}`}
            >
              <span className="bg-emerald" style={{ width: `${(m.progress / m.goal) * 100}%` }} />
            </span>
          </div>
          <span
            className={cn('shrink-0 text-center font-display text-sm font-bold', compact ? 'w-10' : 'w-12')}
          >
            {m.progress}/{m.goal}
          </span>
          {m.claimed ? (
            <span className="shrink-0 font-display text-sm font-bold text-emerald-dark">
              {compact ? '✓' : 'Resgatada'}
            </span>
          ) : m.done ? (
            <PixelButton
              size="sm"
              variant="gold"
              icon={compact ? undefined : 'chest'}
              aria-label={`Resgatar +${m.reward.xp} XP: ${m.title}`}
              loading={claim.isPending && claim.variables === m.code}
              onClick={() => claim.mutate(m.code)}
            >
              {compact ? `+${m.reward.xp}` : `+${m.reward.xp} XP`}
            </PixelButton>
          ) : compact ? null : (
            <span className="shrink-0 font-display text-sm font-bold">+{m.reward.xp} XP</span>
          )}
        </li>
      ))}
    </ul>
  );
}
