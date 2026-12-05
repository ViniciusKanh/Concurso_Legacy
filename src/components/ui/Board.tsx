/**
 * Kit dos painéis de comando (Central de Atendimento, Operações, Meu Dia, Atlas, Arquivo Real…):
 * faixa de título, painéis com cabeçalho em fita, indicadores (KPI) com variação, rosca, barras,
 * linhas e áreas em SVG com traço pixelado. Sem dependências externas; tudo acessível (role="img" + rótulo).
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

export const CHART = {
  violet: '#A48CD9',
  emerald: '#65B987',
  blue: '#75A9DF',
  gold: '#E9B95E',
  ruby: '#D96C68',
  slate: '#9aa0b8',
  orange: '#f2a66f',
};

// ---------------- Formatação ----------------
export function fmtMin(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h >= 48) return `${Math.round(h / 24)} dias`;
  return m ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}
export const fmtPct = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? '—' : `${(v * 100).toFixed(digits).replace('.', ',')}%`;

export function relTime(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - Date.parse(iso));
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'Agora';
  if (m < 60) return `Há ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Há ${h} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
  const d = new Date(iso);
  const hhmm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (h < 48) return `Ontem, ${hhmm}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hhmm}`;
}

/** Minutos decorridos desde a data (para "tempo na fila"). */
export const elapsedMin = (iso: string) => (Date.now() - Date.parse(iso)) / 60_000;

export const longDate = (d = new Date()) => {
  const s = d.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  return s.charAt(0).toUpperCase() + s.slice(1).replace('.', '');
};

/** dd/mm a partir de AAAA-MM-DD. */
export const dm = (civil: string) => `${civil.slice(8, 10)}/${civil.slice(5, 7)}`;
export const weekdayShort = (civil: string) =>
  ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][new Date(`${civil}T12:00:00Z`).getUTCDay()]!;

// ---------------- Estrutura ----------------
/** Faixa de título das telas (ícone, nome, subtítulo e, à direita, data ou ações). */
export function BoardTitle({
  icon,
  title,
  subtitle,
  right,
}: {
  icon: IconName;
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header className="frame frame-gold-night relative mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 py-2">
      <span className="theme-inv-only dossier-kicker w-full">Dossiê de estudos · arquivo do candidato</span>
      <span className="flex items-center gap-3">
        <PixelIcon name={icon} size={44} />
        <h1 className="font-display text-3xl font-bold text-gold text-shadow-pixel sm:text-[2.3rem] sm:leading-none">
          {title}
        </h1>
      </span>
      {subtitle ? (
        <p className="border-gold-dark/70 font-display text-base text-parchment sm:border-l-2 sm:pl-4 sm:text-lg">
          {subtitle}
        </p>
      ) : null}
      {right ? <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div> : null}
    </header>
  );
}

/** Selo de data/hora (canto direito dos títulos). */
export function DateChip({ time }: { time?: boolean }) {
  const now = new Date();
  return (
    <span className="flex items-center gap-2 border-2 border-gold-dark bg-night-deep px-3 py-1 font-display text-sm font-bold text-parchment">
      <PixelIcon name="calendar" size={22} />
      {longDate(now)}
      {time ? ` • ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
    </span>
  );
}

/** Painel com cabeçalho em fita (azul-noturno com ponta recortada) e corpo noturno ou pergaminho. */
export function Panel({
  icon,
  title,
  extra,
  tone = 'night',
  children,
  className,
  bodyClassName,
  id,
}: {
  icon?: IconName;
  title: ReactNode;
  extra?: ReactNode;
  tone?: 'night' | 'parchment';
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  const hid = id ? `${id}-t` : undefined;
  return (
    <section
      aria-labelledby={hid}
      className={cn(
        'frame flex min-w-0 flex-col',
        tone === 'night' ? 'frame-gold-night text-parchment' : 'frame-parchment',
        className,
      )}
    >
      <div className="-mx-1 -mt-1 mb-2 flex flex-wrap items-center gap-2">
        <h2
          id={hid}
          className="inline-flex items-center gap-2 bg-surface py-1 pr-7 pl-2 font-display text-lg leading-tight font-bold text-gold text-shadow-pixel"
          style={{
            clipPath: 'polygon(0 0, 100% 0, calc(100% - 12px) 100%, 0 100%)',
            boxShadow: 'inset 0 -3px 0 var(--color-gold-dark), inset 0 2px 0 rgb(255 255 255 / 0.12)',
          }}
        >
          {icon ? <PixelIcon name={icon} size={24} /> : null}
          {title}
        </h2>
        {extra ? <div className="ml-auto flex flex-wrap items-center gap-1.5">{extra}</div> : null}
      </div>
      <div className={cn('min-h-0 flex-1', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Variação vs. período anterior: ▲/▼ em verde (bom) ou vermelho (ruim). */
export function Delta({
  value,
  unit = 'pct',
  goodWhen = 'up',
}: {
  value: number | null | undefined;
  unit?: 'pct' | 'pp' | 'min' | 'n';
  goodWhen?: 'up' | 'down';
}) {
  if (value === null || value === undefined || !Number.isFinite(value) || value === 0) return null;
  const up = value > 0;
  const good = goodWhen === 'up' ? up : !up;
  const abs = Math.abs(value);
  const text =
    unit === 'pct'
      ? `${(abs * 100).toFixed(abs < 0.1 ? 1 : 0).replace('.', ',')}%`
      : unit === 'pp'
        ? `${(abs * 100).toFixed(1).replace('.', ',')} p.p.`
        : unit === 'min'
          ? fmtMin(abs)
          : String(abs);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 border-2 border-outline px-1 font-display text-xs font-bold whitespace-nowrap',
        good ? 'bg-emerald-dark text-parchment' : 'bg-ruby-dark text-parchment',
      )}
      title="Variação em relação ao período anterior"
    >
      {up ? '▲' : '▼'} {up ? '+' : '−'}
      {text}
    </span>
  );
}

/** Indicador (KPI) com ícone grande, valor e variação. */
export function Kpi({
  icon,
  label,
  value,
  delta,
  sub,
  tone = 'night',
  className,
}: {
  icon: IconName;
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  sub?: ReactNode;
  tone?: 'night' | 'parchment';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'frame flex min-w-0 items-center gap-3 py-2',
        tone === 'night' ? 'frame-gold-night text-parchment' : 'frame-parchment',
        className,
      )}
    >
      <PixelIcon name={icon} size={44} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p
          className={cn('truncate text-sm font-semibold', tone === 'night' ? 'text-muted' : 'text-ink-soft')}
        >
          {label}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 font-display text-[1.7rem] leading-none font-bold">
          {value}
          {delta}
        </p>
        {sub ? (
          <p className={cn('mt-0.5 text-xs', tone === 'night' ? 'text-muted' : 'text-ink-soft')}>{sub}</p>
        ) : null}
      </div>
    </div>
  );
}

/** Botões em pílula para alternar abas/filtros (rádio acessível). */
export function PillTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  size = 'md',
}: {
  items: Array<{ id: T; label: string; count?: number; icon?: IconName }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.id)}
            className={cn(
              'inline-flex items-center gap-1.5 border-2 font-display font-bold transition-colors',
              size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm',
              on
                ? 'border-outline bg-gold text-ink shadow-[inset_0_-3px_0_var(--color-gold-dark)]'
                : 'border-gold-dark bg-night-deep text-parchment hover:border-gold',
            )}
          >
            {it.icon ? <PixelIcon name={it.icon} size={18} /> : null}
            {it.label}
            {it.count !== undefined ? ` (${it.count})` : ''}
          </button>
        );
      })}
    </div>
  );
}

/** Barra horizontal com rótulo e porcentagem. */
export function HBar({
  label,
  value,
  color = CHART.emerald,
  right,
  icon,
  tone = 'night',
  labelWidth = 'w-32 sm:w-36',
}: {
  label: ReactNode;
  value: number | null;
  color?: string;
  right?: ReactNode;
  icon?: IconName;
  tone?: 'night' | 'parchment';
  /** Largura do rótulo (classes Tailwind); use 'w-24' em painéis estreitos ou 'hidden' sem rótulo. */
  labelWidth?: string;
}) {
  const v = value === null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className="flex items-center gap-2 text-sm">
      {icon ? <PixelIcon name={icon} size={20} className="shrink-0" /> : null}
      <span className={cn('shrink-0 truncate font-semibold', labelWidth)}>{label}</span>
      <span
        className={cn(
          'relative h-3.5 flex-1 border-2 border-outline',
          tone === 'night' ? 'bg-night-deep' : 'bg-parchment-2',
        )}
        role="img"
        aria-label={`${typeof label === 'string' ? label : ''} ${value === null ? 'sem dados' : fmtPct(value)}`}
      >
        <span
          className="absolute inset-y-0 left-0"
          style={{ width: `${v * 100}%`, background: color, boxShadow: 'inset 0 -3px 0 rgb(0 0 0 / 0.25)' }}
        />
      </span>
      <span className="w-14 shrink-0 text-right font-display font-bold whitespace-nowrap">
        {right ?? (value === null ? '—' : fmtPct(value))}
      </span>
    </div>
  );
}

/** Rosca em SVG com total ao centro e legenda opcional. */
export function Donut({
  segments,
  center,
  sub,
  size = 150,
  legend = true,
  tone = 'night',
}: {
  segments: Array<{ label: string; value: number; color: string }>;
  center: ReactNode;
  sub?: string;
  size?: number;
  legend?: boolean;
  tone?: 'night' | 'parchment';
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = 40;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 100 100"
          width={size}
          height={size}
          role="img"
          aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(', ') || 'Sem dados'}
          shapeRendering="crispEdges"
        >
          <circle cx="50" cy="50" r={r} fill="none" stroke="#1b1530" strokeWidth="18" />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={tone === 'night' ? '#2e3552' : '#d6c08e'}
            strokeWidth="13"
          />
          {total > 0
            ? segments.map((s) => {
                const len = (s.value / total) * c;
                const el = (
                  <circle
                    key={s.label}
                    cx="50"
                    cy="50"
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="13"
                    strokeDasharray={`${len} ${c - len}`}
                    strokeDashoffset={-acc}
                    transform="rotate(-90 50 50)"
                  />
                );
                acc += len;
                return el;
              })
            : null}
          <circle
            cx="50"
            cy="50"
            r="31"
            fill={tone === 'night' ? '#171a2c' : '#f3e7c9'}
            stroke="#1b1530"
            strokeWidth="2"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-2xl leading-none font-bold">{center}</span>
          {sub ? <span className="mt-0.5 max-w-[56%] text-[11px] leading-tight">{sub}</span> : null}
        </div>
      </div>
      {legend ? (
        <ul className="min-w-[150px] flex-1 space-y-1 text-sm">
          {segments.map((s) => (
            <li key={s.label} className="flex items-center gap-2 leading-tight">
              <span className="h-3 w-3 shrink-0 border-2 border-outline" style={{ background: s.color }} />
              <span className="flex-1">{s.label}</span>
              <span className="font-display font-bold">{s.value}</span>
              <span className="w-12 text-right text-xs opacity-80">
                {total ? fmtPct(s.value / total) : '—'}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Legenda horizontal dos gráficos. */
export function Legend({ items }: { items: Array<{ label: string; color: string; line?: boolean }> }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          {i.line ? (
            <span className="relative h-3 w-5">
              <span className="absolute top-1/2 h-0.5 w-5 -translate-y-1/2" style={{ background: i.color }} />
              <span
                className="absolute top-1/2 left-1.5 h-2 w-2 -translate-y-1/2 border border-outline"
                style={{ background: i.color }}
              />
            </span>
          ) : (
            <span className="h-3 w-3 border-2 border-outline" style={{ background: i.color }} />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

const niceMax = (v: number) => {
  if (v <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = Math.ceil(v / p);
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};

/**
 * Barras agrupadas por categoria + linha opcional em escala 0–100% (eixo à direita).
 * Valores nulos na linha são omitidos (sem dados ≠ zero).
 */
export function BarLineChart({
  labels,
  bars,
  line,
  height = 210,
  tone = 'night',
  yUnit,
  width = 380,
}: {
  labels: string[];
  bars: Array<{ name: string; color: string; values: number[] }>;
  line?: {
    name: string;
    color: string;
    values: Array<number | null>;
    format?: (v: number) => string;
    max?: number;
  };
  height?: number;
  tone?: 'night' | 'parchment';
  yUnit?: string;
  width?: number;
}) {
  const W = width;
  const H = height;
  const pad = { l: 34, r: line ? 40 : 10, t: 10, b: 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxV = niceMax(Math.max(1, ...bars.flatMap((b) => b.values)));
  const lineMax = line?.max ?? 1;
  const n = Math.max(1, labels.length);
  const slot = iw / n;
  const bw = Math.max(4, Math.min(18, (slot * 0.7) / Math.max(1, bars.length)));
  const ink = tone === 'night' ? '#f3e7c9' : '#292238';
  const grid = tone === 'night' ? '#3a4263' : '#d6c08e';
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const pts = line
    ? line.values.map((v, i) =>
        v === null
          ? null
          : ([pad.l + slot * i + slot / 2, pad.t + ih - (Math.min(v, lineMax) / lineMax) * ih] as const),
      )
    : [];
  const aria = labels
    .map(
      (l, i) =>
        `${l}: ${bars.map((b) => `${b.name} ${b.values[i] ?? 0}`).join(', ')}${line && line.values[i] !== null ? `, ${line.name} ${line.format ? line.format(line.values[i]!) : line.values[i]}` : ''}`,
    )
    .join('; ');
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={aria}
      shapeRendering="crispEdges"
    >
      {ticks.map((t) => {
        const y = pad.t + ih - t * ih;
        return (
          <g key={t}>
            <line
              x1={pad.l}
              x2={W - pad.r}
              y1={y}
              y2={y}
              stroke={grid}
              strokeDasharray={t ? '3 3' : undefined}
            />
            <text
              x={pad.l - 4}
              y={y + 4}
              textAnchor="end"
              fontSize="11"
              fill={ink}
              fontFamily="var(--font-display)"
            >
              {Math.round(maxV * t)}
              {t === 1 && yUnit ? yUnit : ''}
            </text>
            {line ? (
              <text x={W - pad.r + 4} y={y + 4} fontSize="11" fill={ink} fontFamily="var(--font-display)">
                {line.format ? line.format(lineMax * t) : Math.round(lineMax * t * 100) + '%'}
              </text>
            ) : null}
          </g>
        );
      })}
      {labels.map((l, i) => {
        const x0 = pad.l + slot * i + slot / 2 - (bw * bars.length) / 2;
        const [a, b] = l.split('\n');
        return (
          <g key={l + i}>
            {bars.map((s, j) => {
              const v = s.values[i] ?? 0;
              const h = (v / maxV) * ih;
              return (
                <rect
                  key={s.name}
                  x={x0 + j * bw}
                  y={pad.t + ih - h}
                  width={bw - 2}
                  height={Math.max(0, h)}
                  fill={s.color}
                  stroke="#1b1530"
                  strokeWidth={h > 0 ? 1.5 : 0}
                />
              );
            })}
            <text
              x={pad.l + slot * i + slot / 2}
              y={H - 18}
              textAnchor="middle"
              fontSize="11"
              fill={ink}
              fontFamily="var(--font-display)"
            >
              {a}
            </text>
            {b ? (
              <text
                x={pad.l + slot * i + slot / 2}
                y={H - 5}
                textAnchor="middle"
                fontSize="10"
                fill={ink}
                opacity="0.8"
                fontFamily="var(--font-display)"
              >
                {b}
              </text>
            ) : null}
          </g>
        );
      })}
      {line ? (
        <>
          <polyline
            points={pts
              .filter((p): p is readonly [number, number] => !!p)
              .map((p) => p.join(','))
              .join(' ')}
            fill="none"
            stroke={line.color}
            strokeWidth="2.5"
            shapeRendering="auto"
          />
          {pts.map((p, i) =>
            p ? (
              <rect
                key={i}
                x={p[0] - 4}
                y={p[1] - 4}
                width="8"
                height="8"
                fill={line.color}
                stroke="#1b1530"
                strokeWidth="1.5"
              />
            ) : null,
          )}
        </>
      ) : null}
    </svg>
  );
}

/** Áreas sobrepostas (evolução diária), com pontos quadrados. */
export function AreaChart({
  labels,
  series,
  height = 190,
  tone = 'parchment',
}: {
  labels: string[];
  series: Array<{ name: string; color: string; values: number[] }>;
  height?: number;
  tone?: 'night' | 'parchment';
}) {
  const W = 520;
  const H = height;
  const pad = { l: 34, r: 12, t: 10, b: 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxV = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const n = labels.length;
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (iw * i) / (n - 1));
  const y = (v: number) => pad.t + ih - (v / maxV) * ih;
  const ink = tone === 'night' ? '#f3e7c9' : '#292238';
  const grid = tone === 'night' ? '#3a4263' : '#d6c08e';
  const step = Math.ceil(n / 10);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={labels
        .map((l, i) => `${l.replace('\n', ' ')}: ${series.map((s) => `${s.name} ${s.values[i]}`).join(', ')}`)
        .join('; ')}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={y(maxV * t)}
            y2={y(maxV * t)}
            stroke={grid}
            strokeDasharray={t ? '3 3' : undefined}
          />
          <text
            x={pad.l - 4}
            y={y(maxV * t) + 4}
            textAnchor="end"
            fontSize="11"
            fill={ink}
            fontFamily="var(--font-display)"
          >
            {Math.round(maxV * t)}
          </text>
        </g>
      ))}
      {series.map((s) => {
        const line = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
        return (
          <g key={s.name}>
            <polygon points={`${x(0)},${y(0)} ${line} ${x(n - 1)},${y(0)}`} fill={s.color} opacity="0.28" />
            <polyline points={line} fill="none" stroke={s.color} strokeWidth="2.5" />
            {n <= 31
              ? s.values.map((v, i) => (
                  <rect
                    key={i}
                    x={x(i) - 3.5}
                    y={y(v) - 3.5}
                    width="7"
                    height="7"
                    fill={s.color}
                    stroke="#1b1530"
                    strokeWidth="1.2"
                  />
                ))
              : null}
          </g>
        );
      })}
      {labels.map((l, i) =>
        i % step === 0 || i === n - 1 ? (
          <g key={i}>
            <text
              x={x(i)}
              y={H - 18}
              textAnchor="middle"
              fontSize="11"
              fill={ink}
              fontFamily="var(--font-display)"
            >
              {l.split('\n')[0]}
            </text>
            <text
              x={x(i)}
              y={H - 5}
              textAnchor="middle"
              fontSize="10"
              fill={ink}
              opacity="0.8"
              fontFamily="var(--font-display)"
            >
              {l.split('\n')[1] ?? ''}
            </text>
          </g>
        ) : null,
      )}
    </svg>
  );
}

/** Estrelas de satisfação (0–5). */
export function Stars({ value, size = 18 }: { value: number | null; size?: number }) {
  const v = Math.round(value ?? 0);
  return (
    <span
      className="inline-flex gap-0.5"
      role="img"
      aria-label={value === null ? 'Sem avaliações' : `${value} de 5 estrelas`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <PixelIcon key={i} name="star" size={size} className={i <= v ? '' : 'opacity-30 grayscale'} />
      ))}
    </span>
  );
}

/** Ponto de status (online / em atendimento / ausente). */
export function StatusDot({ status }: { status: 'online' | 'em_atendimento' | 'ausente' }) {
  const map = {
    online: ['bg-emerald', 'Online'],
    em_atendimento: ['bg-gold', 'Em atendimento'],
    ausente: ['bg-slate-400', 'Ausente'],
  } as const;
  const [c, l] = map[status];
  return (
    <span className="inline-flex items-center gap-1.5 border-2 border-outline bg-night-deep px-1.5 py-0.5 text-xs font-bold text-parchment">
      <span className={cn('h-2.5 w-2.5 border border-outline', c)} />
      {l}
    </span>
  );
}

/** Mensagem honesta para indicadores ainda sem dados. */
export function NoData({ children = 'Ainda sem dados suficientes.' }: { children?: ReactNode }) {
  return <p className="py-4 text-center text-sm opacity-80">{children}</p>;
}

/** Radar (teia) com 3 a 8 eixos; valores 0–1 (nulos contam como 0 e são indicados no rótulo acessível). */
export function RadarChart({
  axes,
  series,
  size = 260,
}: {
  axes: string[];
  series: Array<{ name: string; color: string; values: Array<number | null> }>;
  size?: number;
}) {
  const n = axes.length;
  const c = 100;
  const R = 62;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [c + Math.cos(a) * R * v, c + Math.sin(a) * R * v] as const;
  };
  const ring = (v: number) => axes.map((_, i) => pt(i, v).join(',')).join(' ');
  const aria = axes
    .map(
      (a, i) =>
        `${a}: ${series.map((s) => `${s.name} ${s.values[i] === null ? 'sem dados' : fmtPct(s.values[i], 0)}`).join(', ')}`,
    )
    .join('; ');
  return (
    <svg
      viewBox="-45 0 290 200"
      width={size * 1.45}
      height={size}
      role="img"
      aria-label={aria}
      className="max-w-full"
    >
      {[0.25, 0.5, 0.75, 1].map((v) => (
        <polygon
          key={v}
          points={ring(v)}
          fill={v === 1 ? '#1b2a52' : 'none'}
          stroke="#3f4f8a"
          strokeWidth="1"
        />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, 1);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#3f4f8a" strokeWidth="1" />;
      })}
      {series.map((s) => (
        <g key={s.name}>
          <polygon
            points={s.values.map((v, i) => pt(i, v ?? 0).join(',')).join(' ')}
            fill={s.color}
            fillOpacity="0.3"
            stroke={s.color}
            strokeWidth="2"
          />
          {s.values.map((v, i) => {
            const [x, y] = pt(i, v ?? 0);
            return (
              <rect
                key={i}
                x={x - 2.5}
                y={y - 2.5}
                width="5"
                height="5"
                fill={s.color}
                stroke="#1b1530"
                strokeWidth="0.8"
              />
            );
          })}
        </g>
      ))}
      {axes.map((a, i) => {
        const [x, y] = pt(i, 1.28);
        const short = a.length > 16 ? `${a.slice(0, 15)}…` : a;
        return (
          <text
            key={a}
            x={x}
            y={y + 3}
            textAnchor="middle"
            fontSize="9"
            fill="#f3e7c9"
            fontFamily="var(--font-display)"
          >
            {short}
          </text>
        );
      })}
    </svg>
  );
}
