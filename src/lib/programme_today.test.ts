import { describe, expect, it } from 'vitest';
import { programmeDay } from './programme_today';

const single = (parts: object) => programmeDay({ duration: '8 weeks', templateData: { name: 'Gym session 1', training_type: 'Gym', ...parts } }, 1, 1)!;
const short = (day: ReturnType<typeof programmeDay>) => day!.exercises.map((e) => [e.name, e.sets, e.dose]);

describe('what a programme asks for today', () => {
  it('reads times, distances and sides, and says which part of the workout it is', () => {
    const day = single({
      warm_up: { exercises: [{ name: 'Bike', duration_seconds: 300 }, { name: 'Leg Swings', sets: 2, reps: 10, per_side: true }] },
      main_workout: { exercises: [
        { name: 'Wall Sits', sets: 4, duration_seconds: '30-60' }, { name: 'Dead Hangs', sets: 3, duration_seconds: 'Max (aim 30-60)' },
        { name: "Farmer's Walks", sets: 4, distance_meters: 40 }, { name: 'Squats', sets: 4, reps: '6-8', tempo: '3-1-1', rest_seconds: 180 },
      ] },
      cool_down: { exercises: [{ name: 'Quad Stretch', duration_seconds: 60, per_side: true }] },
    });
    expect(short(day)).toEqual([
      ['Bike', null, '5 min'], ['Leg Swings', 2, '10 per side'], ['Wall Sits', 4, '30-60 sec'], ['Dead Hangs', 3, 'Max (aim 30-60 sec)'],
      ["Farmer's Walks", 4, '40 m'], ['Squats', 4, '6-8'], ['Quad Stretch', null, '60 sec per side'],
    ]);
    expect(day.exercises.map((e) => e.section)).toEqual(['Warm-up', 'Warm-up', ...Array(4).fill('Main workout'), 'Cool-down']);
    expect(day.exercises[5]).toMatchObject({ tempo: '3-1-1', rest: 180 });
  });
  it('takes a circuit apart', () => {
    const day = single({ main_workout: { exercises: [{ name: 'Plank Series', sets: 3, rest_seconds: 45, circuit: [{ name: 'Front Plank', duration_seconds: 45 }, { name: 'Right Side Plank', duration_seconds: 30 }] }] } });
    expect(day.exercises).toMatchObject([
      { name: 'Front Plank', sets: 3, dose: '45 sec', rest: 45, superset: 'A' }, { name: 'Right Side Plank', sets: 3, dose: '30 sec', superset: 'A' },
    ]);
  });
  it('reads what is written in the name', () => {
    const names = ['Tandem stance hold (3x20 sec)', 'Balance on one foot (3x15 sec/side)', 'Jump Squats – 3x10', '20 min easy jog', 'Hip stretch (30 sec each)', 'Circuit (5 rounds, 60-90 sec rest)', '30s high knees'];
    const day = programmeDay({ duration: '4 weeks', templateData: { weekly_structure: [{ week: 1, theme: 'x', sessions: [{ name: 'One', components: names }] }] } }, 1, 1);
    expect(short(day)).toEqual([
      ['Tandem stance hold (3x20 sec)', '3', '20 sec'], ['Balance on one foot (3x15 sec/side)', '3', '15 sec per side'], ['Jump Squats', '3', '10'],
      ['20 min easy jog', null, '20 min'], ['Hip stretch (30 sec each)', null, '30 sec'], ['Circuit (5 rounds, 60-90 sec rest)', null, ''], ['30s high knees', null, '30 sec'],
    ]);
  });
  it('reads rounds and rests written as lines', () => {
    const components = ['5 min warm-up', '3 rounds:', '30s jumping jacks', '30s high knees', '1 min rest', '8 x 30s sprint / 90s rest', '5 min walk'];
    const day = programmeDay({ duration: '4 weeks', templateData: { weekly_structure: [{ week: 1, sessions: [{ name: 'One', components }] }] } }, 1, 1)!;
    expect(day.exercises.map((e) => [e.name, e.sets, e.dose, e.rest, e.superset])).toEqual([
      ['5 min warm-up', null, '5 min', null, null], ['30s jumping jacks', '3', '30 sec', null, 'A'], ['30s high knees', '3', '30 sec', 60, 'A'],
      ['8 x 30s sprint / 90s rest', '8', '30s', '90s', null], ['5 min walk', null, '5 min', null, null],
    ]);
  });
  const stored = (workout_exercises: object[]) => programmeDay({
    program_phases: [{ microcycles: [{ weekNumber: 1, workouts: [{ dayNumber: 1, dayLabel: 'Chest', workout_exercises }] }] }],
  }, 1, 1);
  it('keeps the name when a stored week carries the written exercises', () => {
    expect(short(stored([{ exerciseName: 'Bench Press', sets: 5, repsMin: '6-10', repsMax: '6-10' }]))).toEqual([['Bench Press', 5, '6-10']]);
    expect(short(stored([{ exercises: { id: 'x', name: 'Squat' }, sets: 5, repsMin: 5, repsMax: 8 }]))).toEqual([['Squat', 5, '5-8']]);
  });
  it('groups what is done back to back', () => {
    const day = stored(['Curl', 'TRI-SET: Preacher Curl', 'TRI-SET: Hammer Curls', 'Row', 'SUPERSET: Dips', 'SUPERSET: Pull-Ups'].map((exerciseName) => ({ exerciseName })))!;
    expect(day.exercises.map((e) => [e.name, e.superset])).toEqual([
      ['Curl', null], ['Preacher Curl', 'A'], ['Hammer Curls', 'A'], ['Row', null], ['Dips', 'B'], ['Pull-Ups', 'B'],
    ]);
  });
  it('includes the supersets of a phase', () => {
    const pair = (n: number, a: string, b: string) => ({ superset: n, exercises: [a, b].map((exercise_name) => ({ exercise_name, sets: 2, reps: 12, tempo: 'Slow' })) });
    const day = programmeDay({ templateData: { workouts: [{ workout_number: 5, phase: 1, phase_name: 'Strength', workout_structure: {
      warm_up: { exercises: [{ exercise_name: 'Calves', sets: 1, reps: 1, tempo: '30 sec' }] },
      resistance_training: { structure: 'Supersets', supersets: [pair(1, 'Leg Press', 'Single-leg Squat'), pair(2, 'Chest Press', 'Push-up')] },
    } }] } }, 1, 1)!;
    expect(day.exercises.map((e) => [e.name, e.dose, e.superset, e.section, e.tempo])).toEqual([
      ['Calves', '30 sec', null, 'Warm-up', null], ['Leg Press', '12', 'A', 'Resistance training', 'Slow'], ['Single-leg Squat', '12', 'A', 'Resistance training', 'Slow'],
      ['Chest Press', '12', 'B', 'Resistance training', 'Slow'], ['Push-up', '12', 'B', 'Resistance training', 'Slow'],
    ]);
  });
  it('does not put the exercises of another plan under a stored day', () => {
    const day = programmeDay({
      templateData: { workout_sessions: [{ day: 1, sections: [{ exercises: [{ name: 'Lat Pulldown' }] }] }, { day: 4, sections: [{ exercises: [{ name: 'Leg Press' }] }] }] },
      program_phases: [{ microcycles: [{ weekNumber: 1, workouts: [1, 2].map((dayNumber) => ({ dayNumber, dayLabel: 'Push Day', workout_exercises: [{ exercises: { id: 'd', name: 'Dips' }, sets: 1 }] })) }] }],
    }, 1, 1)!;
    expect(day.exercises.map((e) => e.name)).toEqual(['Dips']);
  });
});
