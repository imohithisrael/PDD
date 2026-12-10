const cache = new Map<string, Intl.DateTimeFormat>();

// Calendar day (YYYY-MM-DD) of a moment in the user's own time zone.
export function dayKey(date: Date, timeZone = 'Asia/Kolkata'): string {
  let fmt = cache.get(timeZone);
  if (!fmt) {
    try {
      fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' });
    }
    cache.set(timeZone, fmt);
  }
  return fmt.format(date);
}

// Hour of day (0-23) of a moment in the user's time zone.
export function localHour(date: Date, timeZone = 'Asia/Kolkata'): number {
  try {
    return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hour12: false }).format(date)) % 24;
  } catch {
    return date.getUTCHours();
  }
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const daysAgo = (n: number, from = new Date()) => new Date(from.getTime() - n * DAY_MS);

export function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
export const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
