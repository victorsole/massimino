import { describe, expect, it } from 'vitest';
import volume from '@/templates/arnold_volume.json';
import golden from '@/templates/arnold_golden_six.json';
import { programmeDay, programmeWeeks } from '@/lib/programme_today';
import { withProgrammeText } from './programme_text';

/** Weeks as the database stores them: the right days, the wrong exercises. */
const stored = (weekNumber: number, days: [number, string][]) => ({
  microcycles: [{ weekNumber, workouts: days.map(([dayNumber, dayLabel]) => ({ dayNumber, dayLabel, workout_exercises: [{ exercises: { id: 'x', name: 'Barbell Pendlay Row' } }] })) }],
});

describe('programmes keep the exercises they were written with', () => {
  it('Classic Volume changes to its second split half way', () => {
    const data: any = volume;
    const days = (v: number) => data.variations[v].workouts.flatMap((w: any) => w.days.map((d: number) => [d, w.workout_name]));
    const programme = withProgrammeText({
      id: 'arnold-volume-workout', name: 'Classic Volume', duration: '16 weeks', templateData: data,
      program_phases: [stored(1, days(0)), stored(9, days(1))],
    });
    for (const [week, variation] of [[1, 0], [9, 1]] as const) {
      for (const workout of data.variations[variation].workouts) {
        const names = workout.muscle_groups.flatMap((g: any) => g.exercises.map((e: any) => e.exercise_name));
        for (const day of workout.days) expect(programmeDay(programme, week, day)!.exercises.map((e) => e.name)).toEqual(names);
      }
    }
  });
  it('the Golden Six are six, with sit-ups to failure', () => {
    const programme = withProgrammeText({
      id: 'arnold-golden-six', name: 'Golden Six', duration: '12 weeks', templateData: golden,
      program_phases: [stored(1, [[1, 'Monday']]), stored(5, [[1, 'Monday']])],
    });
    const exercises = programmeDay(programme, 5, 1)!.exercises;
    expect(exercises).toHaveLength(6);
    expect(exercises[5]).toMatchObject({ name: 'Sit-Ups', sets: 4, dose: expect.stringMatching(/failure/) });
  });
  it('health programmes show the written days, not the imported ones', () => {
    const programme: any = withProgrammeText({
      id: 'k', name: 'Knee-Safe Strength & Rehab Program', duration: '8 weeks', programType: 'MEDICAL_CONDITION', program_phases: [stored(1, [[1, 'x']])],
    });
    const names = programmeWeeks(programme).flatMap((w) => w.days.flatMap((d) => d.exercises.map((e) => e.name)));
    expect(names.length).toBeGreaterThan(20);
    expect(names).not.toContain('Barbell Pendlay Row');
    expect(programme.templateData.exercises_to_avoid.length).toBeGreaterThan(3);
  });
});
