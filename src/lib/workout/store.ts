/**
 * The running workout of one person, on this device.
 *
 * It lives outside React, so it survives moving between pages, and in the browser's storage,
 * so it survives a reload or a gym without coverage. The server gets every change through the
 * outbox; when the app opens, the two are put side by side again.
 */
import type { LastTime } from '@/services/workout/sets';
import type { todayFor } from '@/services/workout/today';
import { fromKg, getWeightPreference, setWeightPreference, storedUnit, toKg, type WeightPreference } from '@/lib/units';
import { formatNumber, parseNumber } from './numbers';
import { Outbox, type Outcome } from './outbox';
import {
  blockFor, changesFor, emptyRow, entryFor, ghostOf, newId, readRow, recordFor, totals, withServer, withoutNulls,
  type Block, type Missing, type SavedSet, type SetKind, type SetRow, type ToDo, type Workout,
} from './plan';
import type { RecordKind } from './records';

/** The Today answer as it arrives: dates are text. */
type Wire<T> = T extends Date ? string : T extends (infer U)[] ? Wire<U>[] : T extends object ? { [K in keyof T]: Wire<T[K]> } : T;
export type Today = Wire<Awaited<ReturnType<typeof todayFor>>>;

export interface Finished {
  id: string;
  title: string | null;
  minutes: number;
  sets: number;
  exercises: number;
  volume: number;
  unit: WeightPreference;
  records: number;
  blocks: Block[];
  /** Null until the server has answered. */
  xp: number | null;
  achievements: string[];
  programme: { name: string; finished: boolean } | null;
}

export interface State {
  /** False until this device and the server have been looked at once. */
  ready: boolean;
  /** The server could not be reached: what is shown comes from this device. */
  offline: boolean;
  workout: Workout | null;
  today: Today | null;
  last: Record<string, LastTime>;
  preference: WeightPreference;
  finished: Finished | null;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
interface Deps {
  storage?: Store;
  fetch?: typeof fetch;
  now?: () => number;
  /** Tell the person that something could not be saved. */
  tell?: (message: string) => void;
}

const two = (n: number) => String(n).padStart(2, '0');
/** The day and the time on the person's own clock. */
export const localDay = (at: Date): string => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
const localTime = (at: Date): string => `${two(at.getHours())}:${two(at.getMinutes())}`;

export class WorkoutStore {
  readonly outbox: Outbox;
  private state: State;
  private listeners = new Set<() => void>();
  private loading: Promise<void> | null = null;
  private storage: Store;
  private fetch: typeof fetch;
  private now: () => number;
  private tell: (message: string) => void;

  constructor(readonly userId: string, deps: Deps = {}) {
    this.storage = deps.storage ?? localStorage;
    this.fetch = deps.fetch ?? ((url, init) => fetch(url, init));
    this.now = deps.now ?? Date.now;
    this.tell = deps.tell ?? (() => {});
    this.outbox = new Outbox(this.key('outbox'), this.arrived, this.storage, this.fetch);
    this.state = {
      ready: false,
      offline: false,
      workout: this.read<Workout>('workout'),
      today: this.read<Today>('today'),
      last: this.read<State['last']>('last') ?? {},
      preference: getWeightPreference(),
      finished: null,
    };
  }

  get = (): State => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private key = (name: string) => `massimino_${name}:${this.userId}`;
  private read<T>(name: string): T | null {
    try {
      return JSON.parse(this.storage.getItem(this.key(name)) ?? 'null');
    } catch {
      return null;
    }
  }
  private keep(name: string, value: unknown): void {
    try {
      if (value === null) this.storage.removeItem(this.key(name));
      else this.storage.setItem(this.key(name), JSON.stringify(value));
    } catch {
      // Full or private storage: everything still works until the page is closed
    }
  }
  private set(change: Partial<State>): void {
    this.state = { ...this.state, ...change };
    if ('workout' in change) this.keep('workout', change.workout);
    if ('today' in change) this.keep('today', change.today);
    if ('last' in change) this.keep('last', change.last);
    this.listeners.forEach((listener) => listener());
  }

  /* ------------------------------------------------------------------ opening */

  /** Look at the server and bring this device in line with it. */
  load = (): Promise<void> => {
    this.loading ??= this.loadNow().finally(() => (this.loading = null));
    return this.loading;
  };

  private async loadNow(): Promise<void> {
    // What is still here goes first, so the answer already includes it
    await this.outbox.flush();
    const answer = await this.fetch('/api/workout/today').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!answer?.data) {
      this.set({ ready: true, offline: true });
      return;
    }
    const today = answer.data as Today;
    this.set({ ready: true, offline: false, today, workout: this.reconciled(today) });
    const upNext = [...(today.programme?.exercises ?? []), ...(this.state.workout?.blocks ?? [])];
    await this.loadLast(upNext.map((e) => e.exerciseId));
  }

  private reconciled(today: Today): Workout | null {
    const mine = this.state.workout;
    const about = mine && `session:${mine.id}`;
    // Started here and not known there yet, or finished here and still on its way
    if (mine && about && this.outbox.has(about)) return mine;
    const server = today.session;
    // Finished or discarded: there, or here with the news still on its way
    if (!server || this.outbox.has(`session:${server.id}`)) return null;
    const saved = server.entries as unknown as SavedSet[];
    const fromProgramme = today.programme?.sessionId === server.id ? today.programme : null;
    const base: Workout = mine?.id === server.id ? mine : {
      id: server.id,
      title: server.title,
      startedAt: new Date(server.startTime).getTime(),
      subscriptionId: fromProgramme?.subscriptionId ?? null,
      blocks: (fromProgramme?.exercises ?? []).map((e) => blockFor(e, this.state.preference)),
    };
    return withServer({ ...base, title: server.title ?? base.title, coached: server.coached }, saved, (id) => this.outbox.has(`set:${id}`), this.state.preference);
  }

  /** How these exercises went before. Asked once per exercise. */
  private async loadLast(ids: string[]): Promise<void> {
    const wanted = Array.from(new Set(ids)).slice(0, 60);
    if (wanted.length === 0) return;
    const params = new URLSearchParams({ ids: wanted.join(',') });
    if (this.state.workout) params.set('session', this.state.workout.id);
    const answer = await this.fetch(`/api/workout/exercises/last?${params}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const found = answer?.data?.exercises as LastTime[] | undefined;
    if (!found) return;
    const last = { ...this.state.last };
    wanted.forEach((id) => delete last[id]);
    found.forEach((l) => (last[l.exerciseId] = l));
    // Held for time before, and nothing written says otherwise: count it in time again
    const timed = new Set(found.filter((l) => l.sets.length > 0 && l.sets.every((s) => s.seconds)).map((l) => l.exerciseId));
    const workout = this.state.workout && {
      ...this.state.workout,
      blocks: this.state.workout.blocks.map((b) =>
        timed.has(b.exerciseId) && !b.goal && !b.rows.some((r) => r.done || r.reps) ? { ...b, timed: true } : b),
    };
    this.set({ last, workout });
  }

  /* ----------------------------------------------------------------- starting */

  start(todo: ToDo[], options: { title?: string | null; subscriptionId?: string | null } = {}): void {
    if (this.state.workout) return;
    const at = new Date(this.now());
    const workout: Workout = {
      id: newId(),
      title: options.title?.trim().slice(0, 100) || null,
      startedAt: this.now(),
      subscriptionId: options.subscriptionId ?? null,
      blocks: todo.map((t) => blockFor(t, this.state.preference)),
    };
    this.set({ workout, finished: null });
    this.outbox.add({
      about: `session:${workout.id}`,
      method: 'POST',
      url: '/api/workout/sessions',
      body: withoutNulls({
        id: workout.id,
        date: localDay(at),
        startTime: localTime(at),
        timezoneOffset: at.getTimezoneOffset(),
        title: workout.title,
        subscriptionId: workout.subscriptionId,
      }),
    });
    void this.loadLast(todo.map((t) => t.exerciseId));
  }

  /** The exercises of a past workout, to do them again. Null when it could not be read. */
  async again(sessionId: string): Promise<ToDo[] | null> {
    const answer = await this.fetch(`/api/workout/entries?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const sets = answer?.entries as SavedSet[] | undefined;
    if (!sets) return null;
    const blocks = withServer(
      { id: '', title: null, startedAt: 0, subscriptionId: null, blocks: [] }, sets, () => false, this.state.preference
    ).blocks;
    return blocks.map((b) => ({
      exerciseId: b.exerciseId, name: b.name, muscles: b.muscles, equipment: b.equipment, image: b.image,
      sets: b.rows.filter((r) => r.kind !== 'warmup').length || 1,
      dose: b.timed ? `${b.rows[0]?.time}` : null,
    }));
  }

  /* ---------------------------------------------------------------- exercises */

  private change(blocks: (blocks: Block[]) => Block[]): void {
    const workout = this.state.workout;
    if (workout) this.set({ workout: { ...workout, blocks: blocks(workout.blocks) } });
  }
  private changeBlock = (key: string, next: (block: Block) => Block) =>
    this.change((blocks) => blocks.map((b) => (b.key === key ? next(b) : b)));
  private changeRow = (key: string, rowId: string, next: Partial<SetRow>) =>
    this.changeBlock(key, (b) => ({ ...b, rows: b.rows.map((r) => (r.id === rowId ? { ...r, ...next } : r)) }));
  private find(key: string, rowId: string): { block: Block; row: SetRow; index: number } | null {
    const block = this.state.workout?.blocks.find((b) => b.key === key);
    const index = block?.rows.findIndex((r) => r.id === rowId) ?? -1;
    return block && index >= 0 ? { block, row: block.rows[index], index } : null;
  }
  /** Exercises done back to back with this one, itself included. */
  together = (block: Block): number =>
    block.superset ? (this.state.workout?.blocks.filter((b) => b.superset === block.superset).length ?? 1) : 1;

  addExercises(todo: ToDo[]): void {
    this.change((blocks) => [...blocks, ...todo.map((t) => blockFor({ sets: 3, ...t }, this.state.preference))]);
    void this.loadLast(todo.map((t) => t.exerciseId));
  }

  removeExercise(key: string): void {
    this.state.workout?.blocks.find((b) => b.key === key)?.rows.forEach((r) => r.done && this.forget(r.id));
    this.change((blocks) => tidySupersets(blocks.filter((b) => b.key !== key)));
  }

  move(key: string, by: -1 | 1): void {
    this.change((blocks) => {
      const from = blocks.findIndex((b) => b.key === key);
      const to = from + by;
      if (from < 0 || to < 0 || to >= blocks.length) return blocks;
      const next = [...blocks];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  }

  /** The machine is taken: do another exercise for the sets that are left. */
  swap(key: string, todo: ToDo): void {
    this.change((blocks) => blocks.flatMap((b) => {
      if (b.key !== key) return [b];
      const done = b.rows.filter((r) => r.done);
      const fresh = { ...blockFor({ ...todo, sets: Math.max(1, b.rows.length - done.length), dose: b.doseText, rest: b.restSeconds, section: b.section }, this.state.preference), superset: b.superset };
      return done.length > 0 ? [{ ...b, rows: done }, fresh] : [fresh];
    }));
    void this.loadLast([todo.exerciseId]);
  }

  setTimed = (key: string, timed: boolean) => this.changeBlock(key, (b) => ({ ...b, timed }));
  setRest = (key: string, restSeconds: number) => this.changeBlock(key, (b) => ({ ...b, restSeconds }));

  /** Do this exercise back to back with the next one, or on its own again. */
  toggleSuperset(key: string): void {
    this.change((blocks) => {
      const i = blocks.findIndex((b) => b.key === key);
      const [block, next] = [blocks[i], blocks[i + 1]];
      if (!block) return blocks;
      if (block.superset) return tidySupersets(blocks.map((b) => (b.key === key ? { ...b, superset: null } : b)));
      if (!next) return blocks;
      const used = new Set(blocks.map((b) => b.superset));
      const letter = next.superset ?? ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].find((l) => !used.has(l)) ?? 'A';
      return blocks.map((b, n) => (n === i || n === i + 1 ? { ...b, superset: letter } : b));
    });
  }

  /* --------------------------------------------------------------------- sets */

  addSet(key: string, kind: SetKind = 'normal'): void {
    this.changeBlock(key, (b) => {
      const row = emptyRow(this.state.preference, kind);
      if (kind !== 'warmup') return { ...b, rows: [...b.rows, row] };
      // Warm-ups go before the working sets
      const at = b.rows.filter((r) => r.kind === 'warmup').length;
      return { ...b, rows: [...b.rows.slice(0, at), row, ...b.rows.slice(at)] };
    });
  }

  removeSet(key: string, rowId: string): void {
    if (this.find(key, rowId)?.row.done) this.forget(rowId);
    this.changeBlock(key, (b) => ({ ...b, rows: b.rows.filter((r) => r.id !== rowId) }));
  }

  /** While typing: only this device. */
  type = (key: string, rowId: string, typed: Partial<Pick<SetRow, 'weight' | 'reps' | 'time'>>) =>
    this.changeRow(key, rowId, typed);

  /** Leaving a field of a set that is done sends the new number. False when it cannot be read. */
  settle(key: string, rowId: string): boolean {
    const found = this.find(key, rowId);
    if (!found?.row.done) return true;
    const { block, row } = found;
    if (!readRow(block, row, { weight: '', reps: '', time: '' }).ok) return false;
    this.changeRow(key, rowId, { record: recordFor(block, row, this.state.last[block.exerciseId]) });
    this.send(block, row);
    return true;
  }

  /** Type of set, effort, form, tempo or a note. */
  setDetails(key: string, rowId: string, details: Partial<Pick<SetRow, 'kind' | 'rpe' | 'form' | 'tempo' | 'note'>>): void {
    this.changeRow(key, rowId, details);
    const found = this.find(key, rowId);
    if (found?.row.done) this.send(found.block, found.row);
  }

  private send = (block: Block, row: SetRow) =>
    this.outbox.add({
      about: `set:${row.id}`, method: 'PUT', url: `/api/workout/entries/${row.id}`, body: changesFor(block, row, this.together(block)),
    });
  private forget = (rowId: string) =>
    this.outbox.add({ about: `set:${rowId}`, method: 'DELETE', url: `/api/workout/entries/${rowId}` });

  /** Mark a set as done, taking the grey numbers for what was left empty. */
  tick(key: string, rowId: string, restSeconds: number | null = null):
    | { done: true; record: RecordKind | null }
    | { done: false; missing: Missing } | null {
    const workout = this.state.workout;
    const found = this.find(key, rowId);
    if (!workout || !found || found.row.done) return null;
    const { block, row, index } = found;
    const last = this.state.last[block.exerciseId];
    const numbers = readRow(block, row, ghostOf(block, index, last, this.state.preference));
    if (!numbers.ok) return { done: false, missing: numbers.missing };

    const done: SetRow = {
      ...row,
      done: true,
      weight: formatNumber(numbers.weight, 2),
      reps: block.timed ? '' : String(numbers.reps),
      time: numbers.seconds ? clock(numbers.seconds) : '',
    };
    done.record = recordFor(block, done, last);
    this.changeRow(key, rowId, done);
    const now = this.find(key, rowId)!.block;
    const entry = entryFor(now, done, localDay(new Date(workout.startedAt)), workout.id, restSeconds, this.together(now));
    this.outbox.add({
      about: `set:${rowId}`, method: 'POST', url: '/api/workout/entries',
      body: { entries: [withoutNulls(entry)] },
    });
    return { done: true, record: done.record };
  }

  /** Ticked by mistake. It comes back with a new id: the old one is deleted on the server. */
  untick(key: string, rowId: string): void {
    if (!this.find(key, rowId)?.row.done) return;
    this.forget(rowId);
    this.changeRow(key, rowId, { id: newId(), done: false, record: null });
  }

  /** What comes after this set, to show while resting. Null when the workout is done. */
  next(key: string, rowId: string): { block: Block; row: SetRow; number: number; rest: boolean } | null {
    const blocks = this.state.workout?.blocks ?? [];
    const at = blocks.findIndex((b) => b.key === key);
    const block = blocks[at];
    if (!block) return null;
    const open = (b: Block) => b.rows.findIndex((r) => !r.done);
    const answer = (b: Block, rest: boolean) => ({ block: b, row: b.rows[open(b)], number: open(b) + 1, rest });
    const round = block.rows.findIndex((r) => r.id === rowId);
    if (block.superset) {
      // The partner that is behind goes first, without resting
      const partners = blocks.filter((b) => b.superset === block.superset && open(b) >= 0);
      const behind = partners.find((b) => b.key !== key && open(b) <= round);
      if (behind) return answer(behind, false);
      if (partners.length > 0) return answer(partners[0], true);
    }
    if (open(block) >= 0) return answer(block, true);
    const later = [...blocks.slice(at + 1), ...blocks.slice(0, at)].find((b) => open(b) >= 0);
    return later ? answer(later, true) : null;
  }

  /* ------------------------------------------------------------ whole workout */

  rename(title: string): void {
    const workout = this.state.workout;
    if (!workout) return;
    const clean = title.trim().slice(0, 100) || null;
    if (clean === workout.title) return;
    this.set({ workout: { ...workout, title: clean } });
    this.outbox.add({ about: `session:${workout.id}`, method: 'PUT', url: '/api/workout/sessions', body: { id: workout.id, title: clean } });
  }

  /** Change between kilograms and pounds; what is on the screen changes with it. */
  setPreference(preference: WeightPreference): void {
    if (preference === this.state.preference) return;
    setWeightPreference(preference);
    const convert = (row: SetRow): SetRow => {
      const typed = parseNumber(row.weight);
      const weight = typed === null ? row.weight : formatNumber(fromKg(toKg(typed, row.unit), preference));
      return { ...row, unit: storedUnit(preference), weight };
    };
    this.set({ preference });
    this.change((blocks) => blocks.map((b) => ({ ...b, rows: b.rows.map(convert) })));
  }

  discard(): void {
    const workout = this.state.workout;
    if (!workout) return;
    this.outbox.drop(workout.blocks.flatMap((b) => b.rows.map((r) => `set:${r.id}`)));
    this.outbox.add({ about: `session:${workout.id}`, method: 'DELETE', url: `/api/workout/sessions?id=${workout.id}` });
    this.set({ workout: null });
  }

  finish(details: { title?: string | null; effort?: number | null; note?: string | null; assessmentId?: string | null } = {}): void {
    const workout = this.state.workout;
    if (!workout) return;
    const end = this.now();
    const about = `session:${workout.id}`;
    const title = details.title === undefined ? workout.title : details.title?.trim().slice(0, 100) || null;
    const told = withoutNulls({
      title: title !== workout.title ? title : null,
      effortLevel: details.effort,
      sessionNotes: details.note?.trim() || null,
      assessmentId: details.assessmentId,
    });
    if (Object.keys(told).length > 0) {
      this.outbox.add({ about, method: 'PUT', url: '/api/workout/sessions', body: { id: workout.id, ...told } });
    }
    const sum = totals(workout, this.state.preference);
    this.set({
      workout: null,
      finished: {
        id: workout.id,
        title,
        minutes: Math.max(1, Math.round((end - workout.startedAt) / 60_000)),
        sets: sum.sets,
        exercises: sum.exercises,
        volume: sum.volume,
        unit: this.state.preference,
        records: sum.records,
        blocks: workout.blocks.map((b) => ({ ...b, rows: b.rows.filter((r) => r.done) })).filter((b) => b.rows.length > 0),
        xp: null,
        achievements: [],
        programme: null,
      },
    });
    this.outbox.add({
      about, method: 'PATCH', url: '/api/workout/sessions', body: { sessionId: workout.id, endTime: new Date(end).toISOString() },
    });
  }

  closeSummary = (): void => this.set({ finished: null });

  /* ------------------------------------------------------------------ answers */

  private arrived = ({ job, ...outcome }: Outcome): void => {
    const [what, id] = job.about.split(':');
    if (!outcome.ok) {
      this.tell(what === 'set' && job.method === 'POST' ? `A set could not be saved: ${outcome.message}` : outcome.message);
      if (what === 'set' && job.method === 'POST') {
        this.change((blocks) => blocks.map((b) => ({ ...b, rows: b.rows.map((r) => (r.id === id ? { ...r, done: false, id: newId() } : r)) })));
      }
      return;
    }
    if (what !== 'session') return;
    if (job.method === 'PATCH' && this.state.finished?.id === id) {
      const game = outcome.data?.gamification;
      this.set({
        finished: {
          ...this.state.finished,
          xp: game?.experience_points?.total ?? 0,
          achievements: game?.achievements_earned ?? [],
          programme: outcome.data?.programme ?? null,
        },
      });
    }
    // The programme moved on, or the last workouts changed
    if (job.method === 'PATCH' || job.method === 'DELETE') void this.load();
  };
}

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${two(seconds % 60)}`;

/** A superset of one is no superset. */
function tidySupersets(blocks: Block[]): Block[] {
  const size = (letter: string | null) => blocks.filter((b) => b.superset === letter).length;
  return blocks.map((b) => (b.superset && size(b.superset) < 2 ? { ...b, superset: null } : b));
}

let current: WorkoutStore | null = null;

/** One store per person and page load, so every screen sees the same workout. */
export function workoutStore(userId: string, tell: (message: string) => void): WorkoutStore {
  if (current?.userId !== userId) {
    current = new WorkoutStore(userId, { tell });
    const again = () => void current?.outbox.flush();
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && again());
  }
  return current;
}

/** Is there anything of this person still waiting on this device? */
export function hasWaiting(userId: string): boolean {
  try {
    return (localStorage.getItem(`massimino_outbox:${userId}`) ?? '[]') !== '[]';
  } catch {
    return false;
  }
}
