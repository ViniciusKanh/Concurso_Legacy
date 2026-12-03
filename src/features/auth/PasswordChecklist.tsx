import { passwordChecks } from '@shared/domain/password';
import { PixelIcon } from '@/components/pixel/PixelIcon';

export function PasswordChecklist({ password, id }: { password: string; id?: string }) {
  const checks = passwordChecks(password).filter((c) => c.id !== 'max' || !c.ok);
  return (
    <ul id={id} className="grid gap-1 text-sm sm:grid-cols-2" aria-label="Requisitos da senha">
      {checks.map((c) => (
        <li key={c.id} className={`flex items-center gap-1 ${c.ok ? 'text-emerald-dark' : 'text-ink-soft'}`}>
          {c.ok ? (
            <PixelIcon name="check" size={16} />
          ) : (
            <span aria-hidden="true" className="inline-block h-3 w-3 border-2 border-ink-soft" />
          )}
          <span>
            {c.label}
            <span className="sr-only">{c.ok ? ' — atendido' : ' — pendente'}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
