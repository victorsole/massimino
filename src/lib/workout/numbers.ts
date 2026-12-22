/** Reading what people type in the workout log. */

/**
 * "62,5" and "62.5" are both 62.5: phone keypads in Spanish, French or Dutch only have the comma.
 * Null when it is not a number.
 */
export function parseNumber(text: string | number | null | undefined): number | null {
  if (typeof text === 'number') return Number.isFinite(text) ? text : null;
  const clean = (text ?? '').trim().replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(clean)) return null;
  return parseFloat(clean);
}

/** 60 → "60", 62.5 → "62.5", 41.666 → "41.7" */
export function formatNumber(value: number, decimals = 1): string {
  return String(Math.round(value * 10 ** decimals) / 10 ** decimals);
}

/** "90", "90 s", "90 sec", "2 min", "1:30", "2-3 min" (the longer one) → seconds. Null when it says none. */
export function parseSeconds(text: string | number | null | undefined): number | null {
  if (typeof text === 'number') return text > 0 ? Math.round(text) : null;
  const clean = (text ?? '').trim().toLowerCase().replace(',', '.');
  const clock = clean.match(/^(?:(\d+):)?(\d{1,3}):(\d{2})$/);
  if (clock) return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  const span = clean.match(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*([a-z]*)/);
  if (!span) return null;
  const value = parseFloat(span[2] ?? span[1]);
  const minutes = /^(m|min|mins|minute|minutes)$/.test(span[3]);
  return value > 0 ? Math.round(minutes ? value * 60 : value) : null;
}

/** 95 → "1:35", 3725 → "1:02:05" */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** How a duration is stored on a set: "HH:MM:SS" */
export function storedDuration(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(seconds / 3600))}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`;
}
