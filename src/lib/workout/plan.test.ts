import { describe, expect, it } from 'vitest';
import type { LastTime } from '@/services/workout/sets';
import { blockFor, changesFor, describeSet, emptyRow, entryFor, ghostOf, readRow, recordFor, totals, withServer, withoutNulls, type Block, type Workout } from './plan';

const past = (weight: number, reps: number, more = {}) => ({ weight, unit: 'KG', reps, seconds: null, rpe: null, warmup: false, ...more });
const last = (sets: LastTime['sets']): LastTime => ({
  exerciseId: 'bench', date: '2026-12-01', sets, notes: [],
  best: sets.filter((s) => !s.warmup).map((s) => ({ weightKg: s.weight, reps: s.reps, seconds: s.seconds })),
});
const bench = (more = {}) => blockFor({ exerciseId: 'bench', name: 'Bench', equipment: ['barbell'], sets: 3, dose: '8-12', rest: '2 min', ...more }, 'kg');
const type = (block: Block, i: number, row: object) => ({ ...block, rows: block.rows.map((r, n) => (n === i ? { ...r, ...row } : r)) });

describe('an exercise to do', () => {
  it('takes sets, repetitions and rest from the programme', () => {
    expect(bench()).toMatchObject({ goal: { min: 8, max: 12 }, restSeconds: 120, timed: false });
    expect(bench().rows).toHaveLength(3);
    expect(bench({ dose: '30 sec' })).toMatchObject({ timed: true, goalSeconds: 30 });
  });
});

describe('grey numbers', () => {
  it('repeat last time, set by set', () => {
    const l = last([past(60, 10), past(60, 9)]);
    expect([0, 1, 2].map((i) => ghostOf(bench(), i, l, 'kg'))).toEqual([
      { weight: '60', reps: '10', time: '' }, { weight: '60', reps: '9', time: '' }, { weight: '60', reps: '9', time: '' },
    ]);
  });
  it('add weight and go back to the bottom of the range when it was full', () => {
    expect(ghostOf(bench(), 0, last([past(60, 12), past(60, 12)]), 'kg')).toMatchObject({ weight: '62.5', reps: '8' });
  });
  it('follow what was done today', () => {
    const block = type(bench(), 0, { done: true, weight: '65', reps: '8' });
    expect(ghostOf(block, 1, last([past(60, 10), past(60, 9)]), 'kg')).toMatchObject({ weight: '65', reps: '9' });
    expect(ghostOf(block, 1, undefined, 'kg')).toMatchObject({ weight: '65', reps: '8' });
  });
  it('show pounds to who uses pounds', () => {
    expect(ghostOf(blockFor({ exerciseId: 'b', name: 'B' }, 'lbs'), 0, last([past(60, 5)]), 'lbs').weight).toBe('132.3');
    const lb = last([{ ...past(135, 12), unit: 'LB' }]);
    expect(ghostOf(blockFor({ exerciseId: 'b', name: 'B', dose: '8-12' }, 'lbs'), 0, lb, 'lbs').weight).toBe('140');
  });
  it('a warm-up suggests nothing and is not counted as a place', () => {
    const block = { ...bench(), rows: [emptyRow('kg', 'warmup'), emptyRow('kg'), emptyRow('kg')] };
    const l = last([past(60, 10), past(60, 7)]);
    expect(ghostOf(block, 0, l, 'kg').weight).toBe('');
    expect(ghostOf(block, 2, l, 'kg').reps).toBe('7');
  });
});

describe('ticking a set', () => {
  const none = { weight: '', reps: '', time: '' };
  it('takes the grey number where nothing was typed', () => {
    const block = type(bench(), 0, { reps: '11' });
    expect(readRow(block, block.rows[0], { weight: '60', reps: '10', time: '' })).toEqual({ ok: true, weight: 60, reps: 11, seconds: null });
  });
  it('reads a decimal comma', () => {
    const block = type(bench(), 0, { weight: '62,5', reps: '8' });
    expect(readRow(block, block.rows[0], none)).toMatchObject({ weight: 62.5 });
    expect(changesFor(block, block.rows[0]).weight).toBe('62.5');
  });
  it('asks for what is missing', () => {
    const block = bench();
    expect(readRow(block, block.rows[0], none)).toEqual({ ok: false, missing: 'weight' });
    expect(readRow(block, { ...block.rows[0], weight: '60' }, none)).toEqual({ ok: false, missing: 'reps' });
    expect(readRow(block, { ...block.rows[0], weight: '60', reps: '8.5' }, none)).toEqual({ ok: false, missing: 'reps' });
    expect(readRow(block, { ...block.rows[0], weight: 'abc', reps: '8' }, none)).toEqual({ ok: false, missing: 'weight' });
  });
  it('needs no weight for bodyweight and timed exercises', () => {
    const pullUp = blockFor({ exerciseId: 'p', name: 'Pull-up', equipment: ['body_only'] }, 'kg');
    expect(readRow(pullUp, { ...pullUp.rows[0], reps: '8' }, none)).toMatchObject({ ok: true, weight: 0 });
    const plank = bench({ dose: '30 sec', equipment: [] });
    expect(readRow(plank, { ...plank.rows[0], time: '1:15' }, none)).toEqual({ ok: true, weight: 0, reps: 1, seconds: 75 });
  });
  it('sends what the server stores', () => {
    const block = type(bench(), 1, { weight: '60', reps: '8', rpe: 8, kind: 'drop' });
    expect(withoutNulls(entryFor(block, block.rows[1], '2026-12-22', 's1', 90))).toEqual({
      id: block.rows[1].id, sessionId: 's1', date: '2026-12-22', exerciseId: 'bench', setNumber: 2,
      setType: 'DROP_SET', isWarmup: false, weight: '60', unit: 'KG', reps: 8, actualRPE: 8, restSeconds: 90,
    });
  });
  it('notices a record', () => {
    const l = last([past(60, 10)]);
    const block = type(bench(), 0, { weight: '62.5', reps: '6', done: true });
    expect(recordFor(block, block.rows[0], l)).toBe('weight');
    const second = type(block, 1, { weight: '62.5', reps: '6', done: true });
    expect(recordFor(second, second.rows[1], l)).toBeNull();
    expect(recordFor(block, block.rows[0], undefined)).toBeNull();
  });
});

describe('the same workout on two devices', () => {
  const saved = (id: string, more = {}) => ({
    id, exerciseId: 'bench', setType: 'STRAIGHT', isWarmup: false, weight: '60', unit: 'KG', reps: 8, duration: null,
    actualRPE: null, formQuality: null, tempo: null, userComments: null,
    exercises: { id: 'bench', name: 'Bench', muscleGroups: ['chest'], equipment: ['barbell'], imageUrl: null }, ...more,
  });
  const workout = (blocks: Block[]): Workout => ({ id: 'w', title: null, startedAt: 0, subscriptionId: null, blocks });
  it('sets from elsewhere fill the open places, then add new ones', () => {
    const merged = withServer(workout([bench({ sets: 1 })]), [saved('a'), saved('b')], () => false, 'kg');
    expect(merged.blocks[0].rows.map((r) => [r.id, r.done])).toEqual([['a', true], ['b', true]]);
  });
  it('an exercise from elsewhere appears', () => {
    const merged = withServer(workout([]), [saved('a', { exerciseId: 'plank', duration: '00:00:45', reps: 1 })], () => false, 'kg');
    expect(merged.blocks[0]).toMatchObject({ exerciseId: 'plank', timed: true });
    expect(merged.blocks[0].rows[0].time).toBe('0:45');
  });
  it('keeps what still waits to be sent and drops what was deleted elsewhere', () => {
    let block = type(bench({ sets: 3 }), 0, { id: 'waiting', done: true, reps: '9' });
    block = type(block, 1, { id: 'deleted', done: true, reps: '9' });
    const merged = withServer(workout([block]), [], (id) => id === 'waiting', 'kg');
    expect(merged.blocks[0].rows.map((r) => r.id).slice(0, 1)).toEqual(['waiting']);
    expect(merged.blocks[0].rows).toHaveLength(2);
  });
  it('adds up the working sets', () => {
    let block = type(bench(), 0, { done: true, kind: 'warmup', weight: '20', reps: '10' });
    block = type(block, 1, { done: true, weight: '60', reps: '10' });
    block = type(block, 2, { reps: '7' });
    expect(totals(workout([block]), 'kg')).toMatchObject({ sets: 1, exercises: 1, volume: 600, unticked: 1 });
  });
});

it('describes a set', () => {
  expect(describeSet({ weight: 60, unit: 'KG', reps: 8 }, 'kg')).toBe('60 kg × 8');
  expect(describeSet({ weight: 0, unit: 'KG', reps: 12 }, 'kg')).toBe('12 reps');
  expect(describeSet({ weight: 0, unit: 'KG', reps: 1, seconds: 45 }, 'kg')).toBe('0:45');
  expect(describeSet({ weight: 135, unit: 'LB', reps: 5 }, 'kg')).toBe('61.2 kg × 5');
});
