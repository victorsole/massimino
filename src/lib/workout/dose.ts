import { parseSeconds } from './numbers';

/** What a programme or a routine asks for in one set. */
export interface Dose {
  /** Repetitions, as a range. Null when the exercise is timed or nothing is written. */
  reps: { min: number; max: number } | null;
  /** Seconds to hold or to go. Null when it is counted in repetitions. */
  seconds: number | null;
  /** The text as written, for people to read. */
  text: string;
}

/** "8-12", "10", "AMRAP", "30 sec", "20 min", 8 → what to do in one set */
export function readDose(written: string | number | null | undefined): Dose {
  const text = String(written ?? '').trim();
  const isTime = /\d\s*(s|sec|secs|second|seconds|min|mins|minute|minutes)\b|^\d+:\d{2}$/i.test(text);
  // "30-60 sec": the shorter one is the goal, holding longer is a record
  if (isTime) return { reps: null, seconds: parseSeconds(text.replace(/(\d+)\s*(?:-|–|to)\s*\d+/, '$1')), text };
  // Metres, kilometres, rounds and breaths are not repetitions
  if (/\d\s*(m|km|metres?|meters?|miles?|rounds?|breaths?)\b/i.test(text)) return { reps: null, seconds: null, text };
  const numbers = text.match(/\d+/g)?.map(Number).filter((n) => n > 0 && n <= 200) ?? [];
  if (!numbers.length) return { reps: null, seconds: null, text };
  const [first, second] = numbers;
  const isRange = /\d+\s*(-|–|to)\s*\d+/i.test(text) && second >= first;
  return { reps: { min: first, max: isRange ? second : first }, seconds: null, text };
}

/** How many sets: 3, "3", "3-4" (the lower one). One when nothing is written. */
export function readSets(written: string | number | null | undefined): number {
  const n = Number(String(written ?? '').match(/\d+/)?.[0] ?? 1);
  return Math.min(Math.max(n, 1), 12);
}
