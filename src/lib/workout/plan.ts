/**
 * The workout on the screen: exercises with their sets, before and after they are done.
 * Pure functions only, so all of it can be tested without a browser.
 */
import { formatClock, formatNumber, parseNumber, parseSeconds } from './numbers';
import { readDose, readSets } from './dose';
import { nextWeight, type NextWeight } from './next_weight';
import { recordBroken, type DoneSet, type RecordKind } from './records';
import { KG_PER_LB, fromKg, storedUnit, toKg, type WeightPreference } from '@/lib/units';
import type { LastTime, PastSet } from '@/services/workout/sets';

/** How a set is done. The names on the right are what the database stores. */
export const SET_TYPE = {
  normal: 'STRAIGHT', warmup: 'STRAIGHT', drop: 'DROP_SET', pyramid: 'PYRAMID', reverse_pyramid: 'REVERSE_PYRAMID',
  rest_pause: 'REST_PAUSE', cluster: 'CLUSTER', emom: 'EMOM', amrap: 'AMRAP',
} as const;
export type SetKind = keyof typeof SET_TYPE;

export const KIND_TEXT: Record<SetKind, string> = {
  normal: 'Normal set', warmup: 'Warm-up', drop: 'Drop set', pyramid: 'Pyramid', reverse_pyramid: 'Reverse pyramid',
  rest_pause: 'Rest-pause', cluster: 'Cluster', emom: 'Every minute (EMOM)', amrap: 'As many as possible (AMRAP)',
};

export interface SetRow {
  id: string;
  kind: SetKind;
  /** As typed; empty means "what the grey number says". */
  weight: string;
  reps: string;
  time: string;
  unit: 'KG' | 'LB';
  done: boolean;
  rpe: number | null;
  form: number | null;
  tempo: string | null;
  note: string | null;
  record: RecordKind | null;
}

export interface Block {
  key: string;
  exerciseId: string;
  name: string;
  muscles: string[];
  equipment: string[];
  image: string | null;
  /** Counted in time instead of repetitions. */
  timed: boolean;
  goal: { min: number; max: number } | null;
  goalSeconds: number | null;
  /** "8-12 reps", "30 sec" as the programme writes it. */
  doseText: string;
  restSeconds: number | null;
  notes: string | null;
  section: string | null;
  /** How fast, as the programme writes it: "4-1-2", "Slow". */
  tempo: string | null;
  /** Exercises with the same letter are done back to back. */
  superset: string | null;
  rows: SetRow[];
}

export interface Workout {
  id: string;
  title: string | null;
  startedAt: number;
  /** The programme this workout belongs to, if any. */
  subscriptionId: string | null;
  /** A coach made this session and wrote a plan for it. */
  coached?: boolean;
  blocks: Block[];
}

/** An exercise to do, from a programme, a routine or the library. */
export interface ToDo {
  exerciseId: string;
  name: string;
  muscles?: string[];
  equipment?: string[];
  image?: string | null;
  sets?: string | number | null;
  dose?: string | null;
  rest?: string | number | null;
  notes?: string | null;
  section?: string | null;
  tempo?: string | null;
  superset?: string | null;
}

/** crypto.randomUUID only exists on https and localhost; a phone on the home network has neither. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const emptyRow = (preference: WeightPreference, kind: SetKind = 'normal'): SetRow => ({
  id: newId(), kind, weight: '', reps: '', time: '', unit: storedUnit(preference), done: false,
  rpe: null, form: null, tempo: null, note: null, record: null,
});

export function blockFor(todo: ToDo, preference: WeightPreference): Block {
  const dose = readDose(todo.dose);
  return {
    key: newId(),
    exerciseId: todo.exerciseId,
    name: todo.name,
    muscles: todo.muscles ?? [],
    equipment: todo.equipment ?? [],
    image: todo.image ?? null,
    timed: dose.seconds !== null,
    goal: dose.reps,
    goalSeconds: dose.seconds,
    doseText: dose.text,
    restSeconds: parseSeconds(todo.rest),
    notes: todo.notes ?? null,
    section: todo.section ?? null,
    tempo: todo.tempo ?? null,
    superset: todo.superset ?? null,
    rows: Array.from({ length: readSets(todo.sets) }, () => emptyRow(preference)),
  };
}

export const isBodyweight = (block: Pick<Block, 'equipment'>): boolean =>
  block.equipment.some((e) => /body/i.test(e));

const working = (sets: PastSet[]) => sets.filter((s) => !s.warmup);
const asDone = (s: PastSet): DoneSet & { rpe: number | null } => ({
  weightKg: toKg(s.weight, s.unit), reps: s.reps, seconds: s.seconds, warmup: s.warmup, rpe: s.rpe,
});

/** The smallest useful jump: 2.5 kg, or 5 lb. */
export const stepKg = (preference: WeightPreference): number => (preference === 'lbs' ? 5 * KG_PER_LB : 2.5);

export function suggestion(block: Block, last: LastTime | undefined, preference: WeightPreference): NextWeight | null {
  if (!last || block.timed) return null;
  const show = (kg: number) => `${formatNumber(fromKg(kg, preference))} ${preference}`;
  return nextWeight(last.sets.map(asDone), block.goal, stepKg(preference), show);
}

export interface Ghost {
  weight: string;
  reps: string;
  time: string;
}

/** The grey numbers of a set: what ticking it without typing anything will save. */
export function ghostOf(block: Block, index: number, last: LastTime | undefined, preference: WeightPreference): Ghost {
  const row = block.rows[index];
  const inUnit = (kg: number) => formatNumber(fromKg(kg, preference));
  if (row.kind === 'warmup') return { weight: '', reps: '', time: '' };

  const place = block.rows.slice(0, index).filter((r) => r.kind !== 'warmup').length;
  const before = working(last?.sets ?? []);
  const same = before[place] ?? before[before.length - 1];
  // The last set done today says more than last week
  const today = block.rows.slice(0, index).filter((r) => r.done && r.kind === 'normal').pop();
  const next = suggestion(block, last, preference);
  const heavier = next && same && next.weightKg > toKg(same.weight, same.unit) + 0.01;

  const weightKg = today ? toKg(parseNumber(today.weight) ?? 0, today.unit) : (next?.weightKg ?? (same ? toKg(same.weight, same.unit) : null));
  const reps = today && !same
    ? parseNumber(today.reps)
    : heavier && block.goal ? block.goal.min : (same && !same.seconds ? same.reps : (block.goal?.min ?? null));
  const seconds = same?.seconds ?? block.goalSeconds;
  return {
    weight: weightKg ? inUnit(weightKg) : isBodyweight(block) ? '0' : '',
    reps: reps ? String(reps) : '',
    time: seconds ? formatClock(seconds) : '',
  };
}

export type Missing = 'weight' | 'reps' | 'time';

/** The numbers a set will be saved with, or the first field that is still needed. */
export function readRow(block: Block, row: SetRow, ghost: Ghost):
  | { ok: true; weight: number; reps: number; seconds: number | null }
  | { ok: false; missing: Missing } {
  const typedWeight = row.weight.trim() || ghost.weight;
  const weight = typedWeight === '' ? null : parseNumber(typedWeight);
  // A plank or a run needs no weight; a barbell does, so nobody saves 0 kg by mistake
  if (weight === null && !(typedWeight === '' && (block.timed || isBodyweight(block)))) return { ok: false, missing: 'weight' };
  if (block.timed) {
    const seconds = parseSeconds(row.time.trim() || ghost.time);
    return seconds ? { ok: true, weight: weight ?? 0, reps: 1, seconds } : { ok: false, missing: 'time' };
  }
  const reps = parseNumber(row.reps.trim() || ghost.reps);
  if (!reps || !Number.isInteger(reps) || reps < 1) return { ok: false, missing: 'reps' };
  return { ok: true, weight: weight ?? 0, reps, seconds: null };
}

/** What the server stores for a done set. */
export function entryFor(block: Block, row: SetRow, date: string, sessionId: string, restSeconds: number | null, together = 1) {
  return {
    id: row.id,
    sessionId,
    date,
    exerciseId: block.exerciseId,
    setNumber: block.rows.findIndex((r) => r.id === row.id) + 1,
    ...changesFor(block, row, together),
    ...(restSeconds ? { restSeconds } : {}),
  };
}

const TOGETHER = [null, null, 'SUPERSET', 'TRISET', 'GIANT_SET'] as const;

/**
 * The part of a set a person can change afterwards; null empties a field.
 * `together` is how many exercises are done back to back with this one.
 */
export function changesFor(block: Block, row: SetRow, together = 1) {
  return {
    setType: (row.kind === 'normal' && TOGETHER[Math.min(together, 4)]) || SET_TYPE[row.kind],
    isWarmup: row.kind === 'warmup',
    weight: formatNumber(parseNumber(row.weight) ?? 0, 2),
    unit: row.unit,
    reps: block.timed ? 1 : (parseNumber(row.reps) ?? 1),
    seconds: block.timed ? parseSeconds(row.time) : null,
    actualRPE: row.rpe,
    formQuality: row.form,
    tempo: row.tempo,
    userComments: row.note,
  };
}

/** New sets are sent without the empty fields. */
export const withoutNulls = <T extends object>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined));

const doneSet = (block: Block, row: SetRow): DoneSet => ({
  weightKg: toKg(parseNumber(row.weight) ?? 0, row.unit),
  reps: block.timed ? 1 : (parseNumber(row.reps) ?? 0),
  seconds: block.timed ? parseSeconds(row.time) : null,
  warmup: row.kind === 'warmup',
});

/** The record a set breaks, against everything before and the sets done earlier today. */
export function recordFor(block: Block, row: SetRow, last: LastTime | undefined): RecordKind | null {
  const earlier = block.rows.filter((r) => r.done && r.id !== row.id).map((r) => doneSet(block, r));
  // Without a history there is nothing to beat, whatever was done today
  return last?.best.length ? recordBroken(doneSet(block, row), [...last.best, ...earlier]) : null;
}

export function totals(workout: Workout, preference: WeightPreference) {
  const done = workout.blocks.flatMap((b) => b.rows.filter((r) => r.done && r.kind !== 'warmup').map((r) => ({ b, r })));
  const volumeKg = done.reduce((sum, { b, r }) => {
    const set = doneSet(b, r);
    return sum + (set.seconds ? 0 : set.weightKg * set.reps);
  }, 0);
  return {
    sets: done.length,
    exercises: workout.blocks.filter((b) => b.rows.some((r) => r.done)).length,
    volume: Math.round(fromKg(volumeKg, preference)),
    records: done.filter(({ r }) => r.record).length,
    /** Numbers typed but never ticked: probably forgotten. */
    unticked: workout.blocks.flatMap((b) => b.rows).filter((r) => !r.done && (r.reps.trim() || r.time.trim())).length,
  };
}

export interface SavedSet {
  id: string;
  exerciseId: string;
  setType: string;
  isWarmup: boolean;
  weight: string;
  unit: string;
  reps: number;
  duration: string | null;
  actualRPE: number | null;
  formQuality: number | null;
  tempo: string | null;
  userComments: string | null;
  exercises: { id: string; name: string; muscleGroups: string[]; equipment: string[]; imageUrl: string | null };
}

const kindOf = (set: SavedSet): SetKind =>
  set.isWarmup ? 'warmup' : ((Object.keys(SET_TYPE) as SetKind[]).find((k) => SET_TYPE[k] === set.setType) ?? 'normal');

const rowOf = (set: SavedSet, preference: WeightPreference): SetRow => ({
  id: set.id,
  kind: kindOf(set),
  weight: formatNumber(fromKg(toKg(parseNumber(set.weight) ?? 0, set.unit), preference), 2),
  reps: String(set.reps),
  time: set.duration ? formatClock(parseSeconds(set.duration) ?? 0) : '',
  unit: storedUnit(preference),
  done: true,
  rpe: set.actualRPE,
  form: set.formQuality,
  tempo: set.tempo,
  note: set.userComments,
  record: null,
});

/**
 * Bring the workout on this device in line with the server: sets logged on another device
 * appear, sets deleted there disappear, and what still waits to be sent (`pending`) stays.
 */
export function withServer(
  workout: Workout, saved: SavedSet[], pending: (setId: string) => boolean, preference: WeightPreference
): Workout {
  const byId = new Map(saved.map((s) => [s.id, s]));
  const blocks = workout.blocks.map((block) => ({
    ...block,
    rows: block.rows
      .filter((row) => !row.done || byId.has(row.id) || pending(row.id))
      .map((row) => {
        const server = byId.get(row.id);
        return server && !pending(row.id) ? { ...rowOf(server, preference), record: row.record } : row;
      }),
  }));
  const known = new Set(blocks.flatMap((b) => b.rows.map((r) => r.id)));
  for (const set of saved) {
    if (known.has(set.id) || pending(set.id)) continue;
    const row = rowOf(set, preference);
    const block = blocks.find((b) => b.exerciseId === set.exerciseId && b.timed === Boolean(set.duration));
    if (!block) {
      blocks.push({
        ...blockFor({ exerciseId: set.exerciseId, name: set.exercises.name, muscles: set.exercises.muscleGroups, equipment: set.exercises.equipment, image: set.exercises.imageUrl }, preference),
        timed: Boolean(set.duration),
        rows: [row],
      });
      continue;
    }
    // It takes the place of a set that was still open
    const open = block.rows.findIndex((r) => !r.done);
    if (open >= 0) block.rows[open] = row;
    else block.rows.push(row);
  }
  return { ...workout, blocks };
}

/** "60 kg × 8", "10 reps", "0:45", "+10 kg × 5" */
export function describeSet(set: { weight: number; unit: string; reps: number; seconds?: number | null }, preference: WeightPreference): string {
  const weight = formatNumber(fromKg(toKg(set.weight, set.unit), preference));
  if (set.seconds) return set.weight > 0 ? `${weight} ${preference}, ${formatClock(set.seconds)}` : formatClock(set.seconds);
  return set.weight > 0 ? `${weight} ${preference} × ${set.reps}` : `${set.reps} ${set.reps === 1 ? 'rep' : 'reps'}`;
}
