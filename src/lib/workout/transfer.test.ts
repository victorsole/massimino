import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from '@/lib/csv';
import { matchExercise, plainName } from './exercise_name';
import { replayRecords } from './records';
import { readDate, readWorkouts, workoutsToCsv, type MovedWorkout, type Reading } from './transfer';

const read = (text: string, unit: 'KG' | 'LB' = 'KG') => readWorkouts(text, unit) as Reading;

describe('CSV', () => {
  it('reads commas, semicolons and tabs, quotes and line breaks inside a cell', () => {
    expect(parseCsv('\uFEFFa,b\r\n"1,5","he said ""go""\nnow"\r\n\r\n')).toEqual([['a', 'b'], ['1,5', 'he said "go"\nnow']]);
    expect(parseCsv('a;b\n62,5;x')).toEqual([['a', 'b'], ['62,5', 'x']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('writes no formulas', () => {
    expect(toCsv([['=HYPERLINK("x")', -5, '-5 kg']])).toBe('\uFEFF"\'=HYPERLINK(""x"")",-5,\'-5 kg\r\n');
  });
});

describe('dates from other apps', () => {
  it.each([
    ['2025-03-28 17:29:00', '2025-03-28T17:29'], ['28 Mar 2025, 17:29', '2025-03-28T17:29'], ['Mar 28, 2025 5:29 PM', '2025-03-28T17:29'],
    ['28/03/2025', '2025-03-28T12:00'], ['2025-03-28T06:05:00Z', '2025-03-28T06:05'], ['12:30', null], ['31/02/2025', null],
  ])('%s', (text, expected) => expect(readDate(text)).toBe(expected));
});

describe('moving workouts', () => {
  it('reads back what it wrote', () => {
    const workouts: MovedWorkout[] = [{
      title: 'Push, heavy', start: '2026-12-01T18:05', minutes: 62, note: '-tired',
      sets: [
        { exercise: 'Barbell Bench Press', kind: 'warmup', weight: 40, unit: 'KG', reps: 10, seconds: null, rpe: null, form: null, note: null },
        { exercise: 'Barbell Bench Press', kind: 'normal', weight: 62.5, unit: 'KG', reps: 8, seconds: null, rpe: 8, form: 4, note: 'Good; "clean"' },
        { exercise: 'Plank', kind: 'normal', weight: 0, unit: 'LB', reps: 1, seconds: 90, rpe: null, form: null, note: null },
      ],
    }];
    expect(read(workoutsToCsv(workouts))).toEqual({ workouts, leftOut: 0, unitUnknown: false });
  });
  it('reads a file with one line per set, a letter for warm-ups and no unit', () => {
    const file = 'Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE\n'
      + '2025-03-28 17:29:00;"Legs";1h 5m;"Squat (Barbell)";W;60,0;8;0;0;;;\n'
      + '2025-03-28 17:29:00;"Legs";1h 5m;"Squat (Barbell)";1;100,5;5;0;0;;;8,5\n'
      + '2025-03-28 17:29:00;"Legs";1h 5m;"Squat (Barbell)";Rest Timer;;;0;120;;;\n'
      + '2025-03-28 17:29:00;"Legs";1h 5m;"Running";1;0;0;5;0;;;\n';
    const { workouts, leftOut, unitUnknown } = read(file, 'LB');
    expect([workouts.length, leftOut, unitUnknown]).toEqual([1, 2, true]);
    expect(workouts[0]).toMatchObject({ title: 'Legs', minutes: 65, start: '2025-03-28T17:29' });
    expect(workouts[0].sets).toMatchObject([{ kind: 'warmup', weight: 60, unit: 'LB' }, { kind: 'normal', weight: 100.5, reps: 5, rpe: 9, seconds: null }]);
  });
  it('reads a file that says kilograms and when the workout ended', () => {
    const file = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"\n'
      + '"Morning","28 Mar 2025, 07:00","28 Mar 2025, 07:45","","Plank","","",0,"normal","","","",60,""\n'
      + '"Morning","28 Mar 2025, 07:00","28 Mar 2025, 07:45","","Curl","","",0,"dropset",12.5,10,"","",""\n';
    const { workouts, unitUnknown } = read(file, 'LB');
    expect(unitUnknown).toBe(false);
    expect(workouts[0].minutes).toBe(45);
    expect(workouts[0].sets).toMatchObject([{ seconds: 60, reps: 1 }, { kind: 'drop', weight: 12.5, unit: 'KG', reps: 10 }]);
  });
  it('sees American dates', () => {
    const { workouts } = read('Date,Exercise,Weight (lbs),Reps\n03/04/2025,Curl,20,10\n03/28/2025,Curl,20,10\n');
    expect(workouts.map((w) => w.start.slice(0, 10))).toEqual(['2025-03-04', '2025-03-28']);
    expect(workouts[0].sets[0].unit).toBe('LB');
  });
  it('says what is wrong with another file', () => {
    expect(readWorkouts('name,email\nA,b@c.d', 'KG')).toHaveProperty('problem');
    expect(readWorkouts('', 'KG')).toHaveProperty('problem');
    expect(readWorkouts('Date,Exercise,Reps\nyesterday,Curl,10', 'KG')).toHaveProperty('problem');
  });
});

describe('names from other apps', () => {
  const library = new Map([
    ['Barbell Bench Press'], ['Bench Press'], ['Push-Ups'], ['Lat Pulldown Cable'], ['Overhead Press', 'barbell'], ['Row', 'cable', 'barbell'],
  ].map(([name, ...equipment]) => [plainName(name), { name, equipment }]));
  it.each([
    ['Bench Press (Barbell)', 'Barbell Bench Press'], ['Bench Press (Dumbbell)', null], ['Push Up', 'Push-Ups'],
    ['Lat Pulldown (Cable)', 'Lat Pulldown Cable'], ['bench press (3x10)', 'Bench Press'],
    ['Overhead Press (Barbell)', 'Overhead Press'], ['Overhead Press (Dumbbell)', null], ['Row (Barbell)', null],
  ])('%s', (name, expected) => expect(matchExercise(name, library)?.name ?? null).toBe(expected));
});

describe('records after an import', () => {
  it('counts each set against the ones before it', () => {
    const set = (id: string, weightKg: number, reps: number, more = {}) => ({ id, weightKg, reps, volumeKg: weightKg * reps, ...more });
    const flags = replayRecords([set('a', 60, 10), set('b', 60, 11), set('w', 100, 1, { warmup: true, volumeKg: 0 }), set('c', 60, 11), set('d', 80, 5), set('e', 80, 5)]);
    expect(flags.filter((f) => f.personalRecord).map((f) => f.id)).toEqual(['b', 'd']);
    expect(flags.filter((f) => f.volumeRecord).map((f) => f.id)).toEqual(['b']);
  });
});
