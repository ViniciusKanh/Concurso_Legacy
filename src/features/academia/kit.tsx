import { useEffect, useState, type ReactNode } from 'react';
import type { RewardDto } from '@shared/api';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { cn } from '@/lib/cn';

/** Ícone temático por disciplina (somente visual). */
export function subjectIcon(name: string): IconName {
  const n = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/portugu|redacao|lingua|texto|gramat/.test(n)) return 'quill';
  if (/direito|legisla|constitu|penal|civil|lei|estatuto|etica/.test(n)) return 'scales';
  if (/informat|tecnologia|computa|dados|sistemas|software|ti\b/.test(n)) return 'computer';
  if (/raciocin|matemat|estatist|logic|financeira|calculo/.test(n)) return 'calculator';
  if (/administra|gestao|governan|planejamento/.test(n)) return 'chart';
  if (/contab|orcament|afo|financ|economia|tribut/.test(n)) return 'coin';
  if (/ingles|espanhol|estrangeira/.test(n)) return 'atlas';
  if (/atualidade|conhecimentos gerais|historia|geografia|realidade/.test(n)) return 'map';
  if (/saude|seguridade|previd|social/.test(n)) return 'heart';
  return 'openbook';
}

const TONES = ['bg-ruby-dark', 'bg-blue-dark', 'bg-emerald-dark', 'bg-violet-dark', 'bg-gold-dark'];
export const subjectTone = (i: number) => TONES[i % TONES.length]!;

export const pct = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? '—' : `${(v * 100).toFixed(digits).replace('.', ',')}%`;

export function fmtMin(m: number): string {
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return h ? (r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`) : `${r} min`;
}

export function fmtDuration(sec: number | null): string {
  if (sec === null) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

/** Data para exibição: datas civis (AAAA-MM-DD) como estão; instantes ISO no fuso do navegador. */
export const civil = (iso: string | null) =>
  !iso
    ? '—'
    : iso.length > 10
      ? new Date(iso).toLocaleDateString('pt-BR')
      : iso.split('-').reverse().join('/');

/** Barra fina com rótulo e valor (estilo dos protótipos). */
export function Meter({
  label,
  value,
  text,
  tone = 'bg-emerald',
  icon,
  className,
}: {
  label: ReactNode;
  value: number | null;
  text?: string;
  tone?: string;
  icon?: IconName;
  className?: string;
}) {
  const w = value === null ? 0 : Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={cn('flex items-center gap-2 text-sm', className)}>
      {icon ? <PixelIcon name={icon} size={20} /> : null}
      <span className="min-w-0 flex-1 truncate font-semibold">{label}</span>
      <span className="pixel-bar h-3 w-[38%] max-w-[180px] shrink-0" aria-hidden="true">
        <span className={tone} style={{ width: `${w}%` }} />
      </span>
      <span className="w-12 shrink-0 text-right font-display font-bold">{text ?? pct(value)}</span>
    </div>
  );
}

/** Recompensas reais (XP/moedas/cristais) — sempre vindas do servidor. */
export function RewardChips({ reward, className }: { reward: RewardDto | null; className?: string }) {
  if (!reward) return null;
  const items: Array<[IconName, string, string]> = [
    ['star', `+${reward.xp} XP`, 'Experiência de estudo'],
    ['coin', `+${reward.coins}`, 'Moedas Legacy'],
    ['crystal', `+${reward.crystals}`, 'Fragmentos de conhecimento'],
  ];
  return (
    <ul className={cn('flex flex-col gap-1.5', className)}>
      {items.map(([icon, v, l]) => (
        <li key={l} className="flex items-center gap-2">
          <PixelIcon name={icon} size={22} />
          <span className="w-20 font-display text-lg font-bold whitespace-nowrap text-gold-light text-shadow-pixel">
            {v}
          </span>
          <span className="text-sm text-parchment">{l}</span>
        </li>
      ))}
    </ul>
  );
}

/** Painel honesto de processamento por IA: etapa real + tempo decorrido (sem porcentagem fictícia). */
export function AiWorking({
  title,
  detail,
  className,
}: {
  title: string;
  detail: string;
  className?: string;
}) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const s = Math.floor((now - start) / 1000);
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn('frame frame-violet flex items-center gap-4 text-parchment', className)}
    >
      <OracleSprite scale={3} className="anim-float shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-lg font-bold text-gold">{title}</p>
        <p className="text-sm text-muted">{detail}</p>
        <p className="mt-1 flex items-center gap-2 font-display text-sm">
          <PixelIcon name="hourglass" size={18} className="anim-float" /> {fmtDuration(s)} decorridos · a
          Gemini costuma levar de 30 s a 2 min
        </p>
      </div>
    </div>
  );
}

/** Faixa-título dos painéis de pergaminho dos protótipos. */
export function Banner({
  icon,
  children,
  tone = 'bg-ruby-dark',
  className,
}: {
  icon?: IconName;
  children: ReactNode;
  tone?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 px-4 py-1 font-display text-lg font-bold text-gold-light text-shadow-pixel',
        tone,
        className,
      )}
      style={{ clipPath: 'polygon(0 0, 100% 0, calc(100% - 8px) 50%, 100% 100%, 0 100%, 8px 50%)' }}
    >
      {icon ? <PixelIcon name={icon} size={22} /> : null}
      {children}
    </span>
  );
}

/** Selo pixelado redondo para números de destaque. */
export function StatTile({ icon, value, label }: { icon: IconName; value: ReactNode; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-1 py-2 text-center">
      <PixelIcon name={icon} size={28} />
      <span className="font-display text-xl leading-none font-bold">{value}</span>
      <span className="text-xs">{label}</span>
    </div>
  );
}

/** Relógio que atualiza a cada segundo enquanto ativo (evita Date.now() durante a renderização). */
export function useNow(active = true): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setT(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return t;
}
