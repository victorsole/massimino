/**
 * The countdown between sets (and for timed sets). It is kept as the moment it ends, so it
 * stays right when the phone sleeps, the page reloads or the person opens another screen.
 */

export interface Countdown {
  kind: 'rest' | 'work';
  /** Epoch milliseconds. */
  endsAt: number;
  seconds: number;
  /** What it is for: the exercise that comes next, or the set being done. */
  label: string;
  setId?: string;
}

export type CountdownEnd = Countdown & { elapsed: number };

const KEY = 'massimino_countdown';
const REST_DEFAULT = 'massimino_rest_seconds';
const REST_BY_EXERCISE = 'massimino_rest_by_exercise';
/** Fired on window when a countdown ends, with the Countdown and the seconds that went by as detail. */
export const COUNTDOWN_END = 'massimino:countdown-end';

let current: Countdown | null = null;
let loaded = false;
const listeners = new Set<() => void>();

const read = <T,>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the countdown still works on this page
  }
};

export function getCountdown(): Countdown | null {
  if (!loaded && typeof window !== 'undefined') {
    loaded = true;
    const saved = read<Countdown | null>(KEY, null);
    current = saved && saved.endsAt > Date.now() ? saved : null;
  }
  return current;
}

function set(next: Countdown | null) {
  current = next;
  write(KEY, next);
  listeners.forEach((listener) => listener());
}

export function subscribeCountdown(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function startCountdown(countdown: Omit<Countdown, 'endsAt'>): void {
  loaded = true;
  prepareSound();
  set({ ...countdown, endsAt: Date.now() + countdown.seconds * 1000 });
}

export function addSeconds(delta: number): void {
  if (!current) return;
  const endsAt = current.endsAt + delta * 1000;
  if (endsAt <= Date.now()) stopCountdown();
  else set({ ...current, endsAt, seconds: Math.max(current.seconds + delta, 1) });
}

export const stopCountdown = (): void => set(null);

/** Called by the bar when time is up. */
export function finishCountdown(): void {
  const done = current;
  if (!done) return;
  const elapsed = Math.max(1, Math.round(done.seconds - Math.max(0, done.endsAt - Date.now()) / 1000));
  set(null);
  alertPerson();
  window.dispatchEvent(new CustomEvent<CountdownEnd>(COUNTDOWN_END, { detail: { ...done, elapsed } }));
}

/** Rest for an exercise: what the person chose for it before, else what is planned, else their usual. */
export function restFor(exerciseId: string, plannedSeconds: number | null): number {
  return read<Record<string, number>>(REST_BY_EXERCISE, {})[exerciseId] ?? plannedSeconds ?? read<number>(REST_DEFAULT, 90);
}

export function rememberRest(exerciseId: string, seconds: number): void {
  write(REST_BY_EXERCISE, { ...read<Record<string, number>>(REST_BY_EXERCISE, {}), [exerciseId]: seconds });
}

let audio: AudioContext | null = null;

/** Browsers only allow sound after a tap: ticking a set is that tap. */
function prepareSound(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function alertPerson(): void {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio || audio.state !== 'running') return;
  [0, 0.25].forEach((delay) => {
    const start = audio!.currentTime + delay;
    const tone = audio!.createOscillator();
    const volume = audio!.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.25, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
    tone.connect(volume).connect(audio!.destination);
    tone.start(start);
    tone.stop(start + 0.2);
  });
}
