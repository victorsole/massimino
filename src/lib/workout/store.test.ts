import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkoutStore } from './store';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};
const BENCH = { exerciseId: 'bench', name: 'Bench', equipment: ['barbell'], muscles: ['chest'], sets: 2, dose: '8-12' };
const ROW = { exerciseId: 'row', name: 'Row', equipment: ['barbell'], muscles: ['back'], sets: 2, dose: '8-12' };

/** A small server: keeps sessions and sets, can be switched off. */
function server() {
  const sets = new Map<string, any>();
  const it = {
    online: true, calls: [] as string[], sets, session: null as any,
    refuse: null as null | string, lastTimes: [] as any[],
    fetch: vi.fn(async (url: any, init: any = {}) => {
      if (!it.online) throw new TypeError('offline');
      const method = init.method ?? 'GET';
      const body = init.body ? JSON.parse(init.body) : null;
      it.calls.push(`${method} ${String(url).split('?')[0]}`);
      const ok = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
      if (url === '/api/workout/today') {
        return ok({ data: { session: it.session && { ...it.session, entries: Array.from(sets.values()) }, programme: null, routines: [], recent: [] } });
      }
      if (String(url).startsWith('/api/workout/exercises/last')) return ok({ data: { exercises: it.lastTimes } });
      if (String(url).startsWith('/api/workout/sessions')) {
        if (method === 'POST') it.session = { id: body.id, title: body.title ?? null, startTime: new Date(0).toISOString() };
        if (method === 'DELETE') { it.session = null; sets.clear(); }
        if (method === 'PATCH') {
          it.session = null;
          return ok({ gamification: { experience_points: { total: 120 }, achievements_earned: ['a1'] }, programme: { name: 'P', finished: false } });
        }
        return ok({ success: true });
      }
      if (it.refuse) return ok({ error: it.refuse }, 400);
      if (method === 'POST') {
        const e = body.entries[0];
        sets.set(e.id, { duration: null, actualRPE: null, formQuality: null, tempo: null, userComments: null, ...e, exercises: { id: e.exerciseId, name: e.exerciseId, muscleGroups: [], equipment: ['barbell'], imageUrl: null } });
      } else {
        const id = String(url).split('/').pop()!;
        if (method === 'DELETE') sets.delete(id);
        else sets.set(id, { ...sets.get(id), ...body });
      }
      return ok({ success: true });
    }),
  };
  return it;
}

describe('the running workout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', memory());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const open = async (s: ReturnType<typeof server>, storage = memory(), told: string[] = []) => {
    const store = new WorkoutStore('u1', { storage, fetch: s.fetch as any, now: () => 1_800_000_000_000, tell: (m) => told.push(m) });
    await store.load();
    return store;
  };
  const block = (store: WorkoutStore, i = 0) => store.get().workout!.blocks[i];
  const type = (store: WorkoutStore, row: number, typed: object, i = 0) => store.type(block(store, i).key, block(store, i).rows[row].id, typed);
  const tick = (store: WorkoutStore, row: number, i = 0) => store.tick(block(store, i).key, block(store, i).rows[row].id);

  it('saves each set when it is ticked, then finishes', async () => {
    const s = server();
    const store = await open(s);
    store.start([BENCH], { title: 'Push' });
    type(store, 0, { weight: '62,5', reps: '10' });
    expect(tick(store, 0)).toEqual({ done: true, record: null });
    // The second one takes the numbers of the first
    expect(tick(store, 1)).toMatchObject({ done: true });
    await settle();
    expect(Array.from(s.sets.values()).map((e) => [e.setNumber, e.weight, e.reps])).toEqual([[1, '62.5', 10], [2, '62.5', 10]]);
    store.finish({ effort: 8, note: 'Good' });
    expect(store.get().finished).toMatchObject({ sets: 2, volume: 1250, xp: null });
    await settle();
    expect(store.get().finished).toMatchObject({ xp: 120, achievements: ['a1'], programme: { name: 'P' } });
    expect(store.get().workout).toBeNull();
    expect(s.calls.filter((c) => c.includes('sessions'))).toEqual(['POST /api/workout/sessions', 'PUT /api/workout/sessions', 'PATCH /api/workout/sessions']);
  });

  it('says what is missing instead of saving 0 kg', async () => {
    const store = await open(server());
    store.start([{ ...BENCH, dose: null }]);
    expect(tick(store, 0)).toEqual({ done: false, missing: 'weight' });
    type(store, 0, { weight: '60' });
    expect(tick(store, 0)).toEqual({ done: false, missing: 'reps' });
  });

  it('a whole workout without a connection arrives later, once', async () => {
    const s = server();
    const storage = memory();
    const first = await open(s, storage);
    s.online = false;
    first.start([BENCH]);
    type(first, 0, { weight: '60', reps: '8' });
    tick(first, 0);
    await settle();
    expect([s.sets.size, first.outbox.waiting()]).toEqual([0, 2]);

    // The phone reloads the page, still without a connection
    const second = await open(s, storage);
    expect(second.get().offline).toBe(true);
    expect(block(second).rows.map((r) => r.done)).toEqual([true, false]);
    tick(second, 1);
    second.finish();
    await settle();
    expect(s.sets.size).toBe(0);

    s.online = true;
    await second.outbox.flush();
    await settle();
    expect(s.sets.size).toBe(2);
    expect(second.outbox.waiting()).toBe(0);
    expect(second.get().finished?.xp).toBe(120);
  });

  it('changing, unticking and removing a set reach the server', async () => {
    const s = server();
    const store = await open(s);
    store.start([BENCH]);
    type(store, 0, { weight: '60', reps: '8' });
    tick(store, 0);
    await settle();
    type(store, 0, { reps: '9' });
    expect(store.settle(block(store).key, block(store).rows[0].id)).toBe(true);
    store.setDetails(block(store).key, block(store).rows[0].id, { rpe: 9, note: 'Hard' });
    await settle();
    expect(Array.from(s.sets.values())[0]).toMatchObject({ reps: 9, actualRPE: 9, userComments: 'Hard' });

    const before = block(store).rows[0].id;
    store.untick(block(store).key, before);
    await settle();
    expect(s.sets.size).toBe(0);
    expect(block(store).rows[0]).toMatchObject({ done: false, reps: '9' });
    expect(block(store).rows[0].id).not.toBe(before);
    tick(store, 0);
    await settle();
    expect(s.sets.size).toBe(1);
    store.removeExercise(block(store).key);
    await settle();
    expect(s.sets.size).toBe(0);
  });

  it('a set the server refuses comes back open, with the reason', async () => {
    const s = server();
    const told: string[] = [];
    const store = await open(s, memory(), told);
    store.start([BENCH]);
    s.refuse = 'This exercise does not exist';
    type(store, 0, { weight: '60', reps: '8' });
    tick(store, 0);
    await settle();
    expect(block(store).rows[0].done).toBe(false);
    expect(told).toEqual(['A set could not be saved: This exercise does not exist']);
  });

  it('discarding removes everything, also what never left', async () => {
    const s = server();
    const store = await open(s);
    store.start([BENCH]);
    type(store, 0, { weight: '60', reps: '8' });
    tick(store, 0);
    await settle();
    store.discard();
    await settle();
    expect([s.session, s.sets.size, store.get().workout, store.outbox.waiting()]).toEqual([null, 0, null, 0]);

    s.online = false;
    store.start([BENCH]);
    await settle();
    store.discard();
    s.online = true;
    await store.outbox.flush();
    expect(s.session).toBeNull();
  });

  it('a workout started on another device opens here, and one finished there closes here', async () => {
    const s = server();
    const phone = await open(s);
    phone.start([BENCH], { title: 'Push' });
    type(phone, 0, { weight: '60', reps: '8' });
    tick(phone, 0);
    await settle();
    const laptop = await open(s);
    expect(laptop.get().workout).toMatchObject({ title: 'Push', blocks: [{ exerciseId: 'bench' }] });
    phone.finish();
    await settle();
    await laptop.load();
    expect(laptop.get().workout).toBeNull();
  });

  it('a workout finished while the server has a problem does not come back', async () => {
    const s = server();
    const store = await open(s);
    store.start([BENCH]);
    await settle();
    const real = s.fetch.getMockImplementation()!;
    s.fetch.mockImplementation(async (url: any, init: any = {}) =>
      init.method === 'PATCH' ? new Response('{}', { status: 503 }) : real(url, init));
    store.finish();
    await settle();
    await store.load();
    expect(store.get().workout).toBeNull();
    expect(store.outbox.waiting()).toBe(1);
    s.fetch.mockImplementation(real);
    await store.outbox.flush();
    expect(store.outbox.waiting()).toBe(0);
  });

  it('supersets go back and forth, and rest after the round', async () => {
    const store = await open(server());
    store.start([BENCH, ROW]);
    store.toggleSuperset(block(store).key);
    expect(store.get().workout!.blocks.map((b) => b.superset)).toEqual(['A', 'A']);
    type(store, 0, { weight: '60', reps: '8' });
    tick(store, 0);
    expect(store.next(block(store).key, block(store).rows[0].id)).toMatchObject({ block: { exerciseId: 'row' }, number: 1, rest: false });
    type(store, 0, { weight: '50', reps: '8' }, 1);
    tick(store, 0, 1);
    expect(store.next(block(store, 1).key, block(store, 1).rows[0].id)).toMatchObject({ block: { exerciseId: 'bench' }, number: 2, rest: true });
    store.toggleSuperset(block(store).key);
    expect(store.get().workout!.blocks.map((b) => b.superset)).toEqual([null, null]);
  });

  it('swapping keeps the sets already done', async () => {
    const store = await open(server());
    store.start([BENCH]);
    type(store, 0, { weight: '60', reps: '8' });
    tick(store, 0);
    store.swap(block(store).key, { exerciseId: 'dumbbell', name: 'Dumbbell press' });
    expect(store.get().workout!.blocks.map((b) => [b.exerciseId, b.rows.length, b.goal?.max])).toEqual([['bench', 1, 12], ['dumbbell', 1, 12]]);
  });

  it('changes everything on the screen to pounds and back', async () => {
    const store = await open(server());
    store.start([BENCH]);
    type(store, 0, { weight: '100', reps: '5' });
    store.setPreference('lbs');
    expect(block(store).rows[0]).toMatchObject({ weight: '220.5', unit: 'LB' });
    store.setPreference('kg');
    expect(block(store).rows[0]).toMatchObject({ weight: '100', unit: 'KG' });
  });

  it('counts in time what was held for time before', async () => {
    const s = server();
    s.lastTimes = [{ exerciseId: 'plank', date: '2026-12-01', sets: [{ weight: 0, unit: 'KG', reps: 1, seconds: 60, rpe: null, warmup: false }], notes: [], best: [] }];
    const store = await open(s);
    store.start([]);
    store.addExercises([{ exerciseId: 'plank', name: 'Plank' }]);
    await settle();
    expect(block(store).timed).toBe(true);
    expect(tick(store, 0)).toMatchObject({ done: true });
    expect(block(store).rows[0].time).toBe('1:00');
  });
});
