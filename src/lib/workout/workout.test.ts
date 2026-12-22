import { describe, expect, it } from 'vitest';
import { formatClock, formatNumber, parseNumber, parseSeconds, storedDuration } from './numbers';
import { readDose, readSets } from './dose';
import { PLATES, describePlates, platesFor } from './plates';
import { estimatedMax, recordBroken } from './records';
import { nextWeight } from './next_weight';
import { musclesOf, setsPerMuscle } from './muscles';

describe('numbers as people type them', () => {
  it('reads the comma and the dot as the same decimal sign', () => {
    expect(parseNumber('62,5')).toBe(62.5);
    expect(parseNumber('62.5')).toBe(62.5);
    expect(parseNumber(' 60 ')).toBe(60);
    expect(parseNumber('60.')).toBe(60);
    expect(parseNumber('0')).toBe(0);
  });
  it('refuses what is not a number', () => {
    for (const bad of ['', '-5', '6o', '1,2,3', '40,45,50', null, undefined, NaN]) expect(parseNumber(bad)).toBeNull();
  });
  it('writes numbers without empty decimals', () => {
    expect([60, 62.5, 41.666].map((n) => formatNumber(n))).toEqual(['60', '62.5', '41.7']);
  });
  it('reads durations', () => {
    expect(['90', '90 s', '2 min', '1:30', '2-3 min', '1:00:00', 45].map(parseSeconds)).toEqual([90, 90, 120, 90, 180, 3600, 45]);
    expect(['', 'none', '0', 0, null].map(parseSeconds)).toEqual([null, null, null, null, null]);
  });
  it('shows and stores durations', () => {
    expect([5, 95, 3725].map(formatClock)).toEqual(['0:05', '1:35', '1:02:05']);
    expect(storedDuration(95)).toBe('00:01:35');
  });
});

describe('what a programme asks for', () => {
  it('reads repetitions', () => {
    expect(readDose('8-12').reps).toEqual({ min: 8, max: 12 });
    expect(readDose(10).reps).toEqual({ min: 10, max: 10 });
    expect(readDose('12 each side').reps).toEqual({ min: 12, max: 12 });
    expect(readDose('6–8').reps).toEqual({ min: 6, max: 8 });
  });
  it('reads time', () => {
    expect(readDose('30 sec').seconds).toBe(30);
    expect(readDose('20 min').seconds).toBe(1200);
    expect(readDose('30-45 s').seconds).toBe(30);
    expect(readDose('Max (aim 30-60 sec)').seconds).toBe(30);
  });
  it('does not take distance, breaths or words for repetitions', () => {
    for (const other of ['400 m', '5 km', '10 breaths', '3 rounds', 'AMRAP', '', null]) {
      expect(readDose(other)).toMatchObject({ reps: null, seconds: null });
    }
  });
  it('reads the number of sets', () => {
    expect([3, '4', '3-4', '', null, 99].map(readSets)).toEqual([3, 4, 3, 1, 1, 12]);
  });
});

describe('plates', () => {
  it('fills one side, heaviest first', () => {
    expect(platesFor(102.5, 20, PLATES.kg.plates)).toEqual({ side: [25, 15, 1.25], missing: 0 });
    expect(platesFor(225, 45, PLATES.lbs.plates)).toEqual({ side: [45, 45], missing: 0 });
    expect(describePlates([20, 20, 2.5])).toBe('2 × 20, 1 × 2.5');
  });
  it('says what is missing, and nothing for the empty bar', () => {
    expect(platesFor(61, 20, PLATES.kg.plates)).toEqual({ side: [20], missing: 1 });
    expect(platesFor(20, 20, PLATES.kg.plates)).toEqual({ side: [], missing: 0 });
    expect(platesFor(10, 20, PLATES.kg.plates)).toEqual({ side: [], missing: 0 });
  });
});

describe('records', () => {
  const set = (weightKg: number, reps: number, more = {}) => ({ weightKg, reps, ...more });
  it('the first time is not a record', () => expect(recordBroken(set(60, 8), [])).toBeNull());
  it('heavier, stronger or more repetitions', () => {
    expect(recordBroken(set(62.5, 5), [set(60, 8)])).toBe('weight');
    expect(recordBroken(set(60, 10), [set(60, 8)])).toBe('strength');
    expect(recordBroken(set(60, 20), [set(60, 15)])).toBe('reps');
    expect(recordBroken(set(60, 8), [set(60, 8)])).toBeNull();
    expect(recordBroken(set(50, 8), [set(60, 8)])).toBeNull();
  });
  it('bodyweight counts repetitions, not every set', () => {
    expect(recordBroken(set(0, 10), [set(0, 12)])).toBeNull();
    expect(recordBroken(set(0, 13), [set(0, 12)])).toBe('reps');
  });
  it('timed sets count time', () => {
    expect(recordBroken(set(0, 1, { seconds: 70 }), [set(0, 1, { seconds: 60 })])).toBe('time');
    expect(recordBroken(set(0, 1, { seconds: 50 }), [set(0, 1, { seconds: 60 })])).toBeNull();
    expect(recordBroken(set(0, 1, { seconds: 50 }), [set(0, 12)])).toBeNull();
  });
  it('warm-ups neither break nor hold a record', () => {
    expect(recordBroken(set(100, 1, { warmup: true }), [set(60, 8)])).toBeNull();
    expect(recordBroken(set(70, 1), [set(60, 8), set(80, 1, { warmup: true })])).toBe('weight');
  });
  it('estimates the maximum only from low repetitions', () => {
    expect(estimatedMax(set(100, 1))).toBe(100);
    expect(estimatedMax(set(100, 6))).toBeCloseTo(120);
    expect(estimatedMax(set(40, 20))).toBeNull();
  });
});

describe('the weight for today', () => {
  const kg = (n: number) => `${formatNumber(n)} kg`;
  const done = (weightKg: number, ...reps: number[]) => reps.map((r) => ({ weightKg, reps: r }));
  const goal = { min: 8, max: 12 };
  it('adds weight when every set reached the top of the range', () => {
    expect(nextWeight(done(60, 12, 12, 12), goal, 2.5, kg)).toMatchObject({ weightKg: 62.5 });
  });
  it('stays while the range is not full, or when it took everything', () => {
    expect(nextWeight(done(60, 12, 10, 9), goal, 2.5, kg)?.weightKg).toBe(60);
    expect(nextWeight([{ weightKg: 60, reps: 12, rpe: 10 }], goal, 2.5, kg)?.weightKg).toBe(60);
  });
  it('goes lighter when no set reached the bottom', () => {
    expect(nextWeight(done(60, 6, 5), goal, 2.5, kg)?.weightKg).toBe(55);
  });
  it('looks at the heaviest working sets only', () => {
    const last = [{ weightKg: 40, reps: 12, warmup: true }, ...done(50, 12), ...done(60, 12, 12)];
    expect(nextWeight(last, goal, 2.5, kg)?.weightKg).toBe(62.5);
  });
  it('says nothing without a last time or without weight', () => {
    expect(nextWeight([], goal, 2.5, kg)).toBeNull();
    expect(nextWeight([{ weightKg: 0, reps: 12 }], goal, 2.5, kg)).toBeNull();
  });
});

describe('muscles', () => {
  it('reads the many names of the library', () => {
    expect(musclesOf(['Quadriceps', 'glutes', 'Lower Back', 'quads'])).toEqual(['Quads', 'Glutes', 'Lower back']);
    expect(musclesOf(['Lats', 'Upper Back', 'Rear Deltoids'])).toEqual(['Back', 'Shoulders']);
    expect(musclesOf(['Full Body', 'cardio'])).toEqual([]);
  });
  it('counts a whole set for the first muscle and half for the others', () => {
    const total = setsPerMuscle([
      { muscleGroups: ['chest', 'triceps'] },
      { muscleGroups: ['chest', 'triceps'] },
      { muscleGroups: ['chest'], warmup: true },
    ]);
    expect([total.Chest, total.Triceps, total.Back]).toEqual([2, 1, 0]);
  });
});
