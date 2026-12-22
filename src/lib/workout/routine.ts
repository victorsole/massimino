import { formatClock, parseSeconds } from './numbers';
import type { ToDo } from './plan';

/** An exercise in the routine editor, as it is typed. */
export interface RoutineRow {
  key: string;
  exerciseId: string;
  name: string;
  sets: string;
  dose: string;
  rest: string;
  notes: string | null;
  weight: string | null;
  /** Done back to back with the next one. */
  joined: boolean;
}

export type RoutineExercise = Pick<ToDo, 'exerciseId' | 'name' | 'sets' | 'dose' | 'rest' | 'notes' | 'superset'> & { weight?: string | null };

let made = 0;

export function toRows(exercises: RoutineExercise[]): RoutineRow[] {
  return exercises.map((e, i) => {
    const rest = parseSeconds(e.rest);
    return {
      key: `r${made++}`,
      exerciseId: e.exerciseId,
      name: e.name,
      sets: String(e.sets ?? 3),
      dose: e.dose || '8-12',
      rest: rest ? formatClock(rest) : '',
      notes: e.notes ?? null,
      weight: e.weight ?? null,
      joined: Boolean(e.superset) && exercises[i + 1]?.superset === e.superset,
    };
  });
}

/** What the server keeps. Exercises done back to back get the same letter: A, B, C. */
export function fromRows(rows: RoutineRow[]) {
  let group = -1;
  return rows.map((row, i) => {
    const follows = i > 0 && rows[i - 1].joined;
    const leads = row.joined && i < rows.length - 1;
    if (leads && !follows) group++;
    const rest = parseSeconds(row.rest);
    return {
      exerciseId: row.exerciseId,
      order: i + 1,
      sets: Math.min(Math.max(parseInt(row.sets, 10) || 1, 1), 20),
      reps: row.dose.trim(),
      ...(rest && { restTime: `${rest} sec` }),
      ...(row.notes && { notes: row.notes }),
      ...(row.weight && { weight: row.weight }),
      ...((leads || follows) && { isSuperset: true, supersetGroup: String.fromCharCode(65 + group) }),
    };
  });
}

/** Exercises stay back to back only while the same two are next to each other. */
function relink(before: RoutineRow[], after: RoutineRow[]): RoutineRow[] {
  const pairs = new Set(before.flatMap((row, i) => (row.joined && before[i + 1] ? [`${row.key} ${before[i + 1].key}`, `${before[i + 1].key} ${row.key}`] : [])));
  return after.map((row, i) => ({ ...row, joined: pairs.has(`${row.key} ${after[i + 1]?.key}`) }));
}

/** The rows with one of them a place up (-1) or down (1). */
export function moved(rows: RoutineRow[], index: number, by: -1 | 1): RoutineRow[] {
  const to = index + by;
  if (to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  [next[index], next[to]] = [next[to], next[index]];
  return relink(rows, next);
}

export const without = (rows: RoutineRow[], index: number): RoutineRow[] => relink(rows, rows.filter((_, i) => i !== index));
