/** Indicador circular. value null = sem evidências (não é desempenho zero). */
export function Ring({
  label,
  value,
  color,
  detail,
}: {
  label: string;
  value: number | null;
  color: string;
  detail?: string;
}) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = value === null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <figure className="flex flex-col items-center gap-1 text-center">
      <svg
        viewBox="0 0 64 64"
        width="84"
        height="84"
        role="img"
        aria-label={value === null ? `${label}: sem dados ainda` : `${label}: ${Math.round(pct * 100)}%`}
      >
        <circle cx="32" cy="32" r={r} fill="none" stroke="#101222" strokeWidth="9" />
        {value === null ? (
          <circle cx="32" cy="32" r={r} fill="none" stroke="#3a4263" strokeWidth="6" strokeDasharray="4 4" />
        ) : (
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeDasharray={`${c * pct} ${c}`}
            transform="rotate(-90 32 32)"
            strokeLinecap="butt"
          />
        )}
        <text
          x="32"
          y="37"
          textAnchor="middle"
          fontFamily="Pixelify Sans, monospace"
          fontWeight="700"
          fontSize="14"
          fill="#F3E7C9"
        >
          {value === null ? '—' : `${Math.round(pct * 100)}%`}
        </text>
      </svg>
      <figcaption className="font-display text-sm font-bold">{label}</figcaption>
      {detail ? <p className="text-xs text-muted">{detail}</p> : null}
    </figure>
  );
}
