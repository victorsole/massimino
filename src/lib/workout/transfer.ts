/** Workouts as a CSV file: ours, and the ones other workout apps export. One row is one set. */
import { parseCsv, toCsv } from '@/lib/csv';
import { formatNumber, parseNumber, parseSeconds } from './numbers';
import type { SetKind } from './plan';

export interface MovedSet {
  exercise: string;
  kind: SetKind;
  weight: number;
  unit: 'KG' | 'LB';
  reps: number;
  seconds: number | null;
  rpe: number | null;
  form: number | null;
  note: string | null;
}

export interface MovedWorkout {
  title: string | null;
  /** Local time, "YYYY-MM-DDTHH:MM". */
  start: string;
  minutes: number | null;
  note: string | null;
  sets: MovedSet[];
}

const HEAD = ['Date', 'Start', 'Minutes', 'Workout', 'Workout note', 'Exercise', 'Set', 'Type', 'Weight', 'Unit', 'Reps', 'Seconds', 'RPE', 'Form', 'Note'];

export function workoutsToCsv(workouts: MovedWorkout[]): string {
  return toCsv([
    HEAD,
    ...workouts.flatMap((w) => w.sets.map((s, i) => [
      w.start.slice(0, 10), w.start.slice(11, 16), w.minutes, w.title, w.note, s.exercise, i + 1, s.kind,
      formatNumber(s.weight, 2), s.unit.toLowerCase(), s.seconds ? null : s.reps, s.seconds, s.rpe, s.form, s.note,
    ])),
  ]);
}

/** What a column is called, here and in other apps. The first that is found counts. */
const NAMES = {
  date: ['date', 'start_time', 'start time', 'workout date', 'datetime', 'day'],
  start: ['start'],
  end: ['end_time', 'end time'],
  duration: ['duration', 'duration (sec)', 'workout duration', 'minutes'],
  title: ['workout', 'workout name', 'title', 'workout title', 'routine', 'routine name'],
  workoutNote: ['workout note', 'workout notes', 'description'],
  exercise: ['exercise', 'exercise name', 'exercise_title', 'exercise title'],
  kind: ['type', 'set_type', 'set type', 'set order'],
  weight: ['weight', 'weight (kg)', 'weight_kg', 'weight (lb)', 'weight (lbs)', 'weight_lb', 'weight_lbs', 'weight (kgs)'],
  unit: ['unit', 'weight unit', 'weight_unit', 'units'],
  reps: ['reps', 'repetitions', 'rep'],
  seconds: ['seconds', 'duration_seconds', 'time (sec)', 'time'],
  rpe: ['rpe'],
  form: ['form'],
  note: ['note', 'notes', 'exercise_notes', 'exercise notes', 'comment'],
} as const;
type Column = keyof typeof NAMES;

const KINDS: [RegExp, SetKind][] = [
  [/^w$|warm/i, 'warmup'], [/^d$|drop/i, 'drop'], [/reverse_pyramid/i, 'reverse_pyramid'], [/pyramid/i, 'pyramid'],
  [/rest.?pause/i, 'rest_pause'], [/cluster/i, 'cluster'], [/emom/i, 'emom'], [/amrap/i, 'amrap'],
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const two = (n: number | string) => String(n).padStart(2, '0');

/** "2025-03-28 17:29:00", "28 Mar 2025, 17:29", "Mar 28, 2025 5:29 PM" and "28/03/2025" → "2025-03-28T17:29" */
export function readDate(text: string, monthFirst = false): string | null {
  const t = text.trim();
  let parts: [number, number, number] | null = null;
  const iso = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  const numbers = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  const dayWord = t.match(/^(\d{1,2})\.? ([a-z]{3})[a-z]*\.?,? (\d{4})/i);
  const wordDay = t.match(/^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i);
  if (iso) parts = [+iso[1], +iso[2], +iso[3]];
  else if (numbers) parts = monthFirst ? [+numbers[3], +numbers[1], +numbers[2]] : [+numbers[3], +numbers[2], +numbers[1]];
  else if (dayWord) parts = [+dayWord[3], MONTHS.indexOf(dayWord[2].toLowerCase()) + 1, +dayWord[1]];
  else if (wordDay) parts = [+wordDay[3], MONTHS.indexOf(wordDay[1].toLowerCase()) + 1, +wordDay[2]];
  if (!parts) return null;
  const [y, m, d] = parts;
  const real = new Date(Date.UTC(y, m - 1, d));
  if (real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d || y < 1970) return null;
  const clock = t.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?/i);
  let hour = clock ? +clock[1] : 12;
  if (clock?.[3]) hour = (hour % 12) + (clock[3].toLowerCase() === 'p' ? 12 : 0);
  return `${y}-${two(m)}-${two(d)}T${two(hour)}:${clock?.[2] ?? '00'}`;
}

/** "1h 5m", "45m", 3900 seconds or 65 minutes → minutes */
function readMinutes(text: string, header: string): number | null {
  const words = text.match(/^(?:(\d+)\s*h\w*)?\s*(?:(\d+)\s*m\w*)?\s*(?:\d+\s*s\w*)?$/i);
  if (words && (words[1] || words[2])) return Number(words[1] ?? 0) * 60 + Number(words[2] ?? 0);
  const number = parseNumber(text);
  if (number === null) return null;
  return Math.round(header === 'minutes' ? number : number / 60);
}

export interface Reading {
  workouts: MovedWorkout[];
  /** Rows that are no set we can keep, such as cardio measured only in distance. */
  leftOut: number;
  /** The file does not say kilograms or pounds: the person has to. */
  unitUnknown: boolean;
}

/** Read a file. `unit` is used where the file does not say. The text of a problem when it is not a list of sets. */
export function readWorkouts(text: string, unit: 'KG' | 'LB'): Reading | { problem: string } {
  const [head, ...rows] = parseCsv(text);
  if (!head) return { problem: 'This file is empty.' };
  const headers = head.map((h) => h.trim().toLowerCase());
  const at = {} as Record<Column, number>;
  (Object.keys(NAMES) as Column[]).forEach((c) => {
    at[c] = NAMES[c].map((n) => headers.indexOf(n)).find((i) => i >= 0) ?? -1;
  });
  const missing = (['date', 'exercise'] as const).filter((c) => at[c] < 0);
  if (missing.length > 0 || (at.reps < 0 && at.seconds < 0)) {
    return { problem: 'This file has no list of sets. It needs a first line with at least the columns Date, Exercise, Weight and Reps.' };
  }
  const get = (row: string[], c: Column): string => (row[at[c]] ?? '').trim().replace(/^'(?=[=+\-@])/, '');

  // 28/03/2025 or 03/28/2025: one day above 12 tells for the whole file
  const monthFirst = rows.some((r) => Number(get(r, 'date').match(/^\d{1,2}[-/.](\d{1,2})[-/.]\d{4}/)?.[1] ?? 0) > 12);
  const said = /lb/.test(headers[at.weight] ?? '') ? 'LB' : /kg/.test(headers[at.weight] ?? '') ? 'KG' : null;

  const workouts = new Map<string, MovedWorkout>();
  let leftOut = 0;
  let unitUnknown = false;
  for (const row of rows) {
    const clock = get(row, 'start');
    const start = readDate(`${get(row, 'date')}${clock ? ` ${clock}` : ''}`, monthFirst);
    const exercise = get(row, 'exercise').slice(0, 100);
    const seconds = Math.min(86_399, parseSeconds(get(row, 'seconds')) ?? 0);
    const reps = Math.round(parseNumber(get(row, 'reps')) ?? 0);
    const type = get(row, 'kind');
    if (!start || !exercise || (reps < 1 && seconds < 1) || reps > 1000 || /rest|note/i.test(type.replace(/rest.?pause/i, ''))) {
      leftOut += 1;
      continue;
    }
    const weight = parseNumber(get(row, 'weight')) ?? 0;
    const cell = get(row, 'unit').toLowerCase();
    const known = said ?? (/^lb|^pound/.test(cell) ? 'LB' : /^kg|^kilo/.test(cell) ? 'KG' : null);
    if (!known && weight > 0) unitUnknown = true;

    const title = get(row, 'title').slice(0, 100) || null;
    const key = `${start}|${title}`;
    if (!workouts.has(key)) {
      const end = readDate(get(row, 'end'), monthFirst);
      const minutes = end ? Math.round((Date.parse(`${end}Z`) - Date.parse(`${start}Z`)) / 60_000) : readMinutes(get(row, 'duration'), headers[at.duration] ?? '');
      workouts.set(key, {
        title, start, note: get(row, 'workoutNote').slice(0, 1000) || null, sets: [],
        minutes: minutes && minutes > 0 && minutes <= 720 ? minutes : null,
      });
    }
    const rpe = Math.round(parseNumber(get(row, 'rpe')) ?? 0);
    const form = Math.round(parseNumber(get(row, 'form')) ?? 0);
    workouts.get(key)!.sets.push({
      exercise,
      kind: KINDS.find(([is]) => is.test(type))?.[1] ?? 'normal',
      weight: Math.min(weight, 2000),
      unit: known ?? unit,
      reps: Math.max(reps, 1),
      // Some apps write 0 seconds on every set
      seconds: reps > 0 ? null : seconds,
      rpe: rpe >= 1 && rpe <= 10 ? rpe : null,
      form: form >= 1 && form <= 5 ? form : null,
      note: get(row, 'note').slice(0, 500) || null,
    });
  }
  if (workouts.size === 0) return { problem: 'No sets were found in this file.' };
  return { workouts: Array.from(workouts.values()).sort((a, b) => a.start.localeCompare(b.start)), leftOut, unitUnknown };
}
