/** Data civil (AAAA-MM-DD) no fuso do usuário. */
export function todayInTimezone(tz: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function daysBetweenCivil(from: string, to: string): number {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export function addDaysCivil(date: string, days: number): string {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10) + days));
  return d.toISOString().slice(0, 10);
}

/** Sequência de dias consecutivos com estudo terminando hoje (ou ontem, se hoje ainda não estudou). */
export function streakFrom(days: Set<string>, today: string): number {
  let cur = days.has(today) ? today : addDaysCivil(today, -1);
  let n = 0;
  while (days.has(cur)) {
    n++;
    cur = addDaysCivil(cur, -1);
  }
  return n;
}
