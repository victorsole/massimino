import { describe, expect, it } from 'vitest';
import { exerciseDays, measuresOf, mondayOf, musclesPerWeek, perDay, perWeek, weekStreak, type LoggedSet } from './progress';

const set = (day: string, more: Partial<LoggedSet> = {}): LoggedSet => ({ day, weightKg: 60, reps: 10, muscleGroups: ['chest', 'triceps'], ...more });
const today = '2026-12-22'; // a Tuesday

describe('progress', () => {
  it('weeks start on Monday, also across a year', () => {
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(mondayOf('2027-01-01')).toBe('2026-12-28');
  });
  it('adds up days without warm-ups, and timed sets without volume', () => {
    expect(perDay([set(today), set(today, { warmup: true }), set(today, { seconds: 60 })])).toEqual([{ day: today, sets: 2, volumeKg: 600 }]);
  });
  it('keeps the empty weeks', () => {
    const weeks = perWeek(perDay([set('2026-12-08'), set('2026-12-10'), set(today)]), today, 3);
    expect(weeks.map((w) => [w.week, w.workouts, w.sets])).toEqual([['2026-12-07', 2, 2], ['2026-12-14', 0, 0], ['2026-12-21', 1, 1]]);
  });
  it('counts weeks in a row; an open week does not break the row', () => {
    const days = perDay([set('2026-12-01'), set('2026-12-08'), set('2026-12-15')]);
    expect(weekStreak(days, today)).toBe(3);
    expect(weekStreak(perDay([set('2026-12-08')]), today)).toBe(0);
    expect(weekStreak([], today)).toBe(0);
  });
  it('compares each muscle with the four weeks before', () => {
    const past = ['2026-11-24', '2026-12-01', '2026-12-08', '2026-12-15'].flatMap((d) => [set(d), set(d)]);
    const [chest, triceps] = musclesPerWeek([...past, set(today), set(today), set(today)], today);
    expect(chest).toEqual({ muscle: 'Chest', thisWeek: 3, before: 2 });
    expect(triceps).toEqual({ muscle: 'Triceps', thisWeek: 1.5, before: 1 });
  });
  it('follows one exercise and picks what is worth drawing', () => {
    const days = exerciseDays([set('2026-12-01', { weightKg: 60, reps: 10 }), set('2026-12-01', { weightKg: 70, reps: 3 }), set(today, { weightKg: 65, reps: 10 })]);
    expect(days.map((d) => [d.weight, d.reps, Math.round(d.max!)])).toEqual([[70, 10, 80], [65, 10, 87]]);
    expect(measuresOf(days)[0]).toBe('max');
    expect(measuresOf(exerciseDays([set(today, { weightKg: 0 })]))).toEqual(['reps']);
    expect(measuresOf(exerciseDays([set(today, { weightKg: 0, reps: 1, seconds: 60 })]))).toEqual(['time']);
  });
});
