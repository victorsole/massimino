import { describe, expect, it } from 'vitest';
import { asksForWorkout, proposedRoutine } from './proposal';

describe('a workout that Massichat proposes', () => {
  it('becomes a routine with every exercise under its own name', () => {
    const routine = proposedRoutine({
      title: ' Leg day ', description: 'Easy',
      items: [{ exerciseName: 'Goblet Squat', sets: 4, reps: '8-12', restSeconds: '90', notes: 'Slow' }, { exerciseName: 'Dragon Walk', reps: 10 }],
    });
    expect(routine).toEqual({
      name: 'Leg day', description: 'Easy',
      exercises: [
        { name: 'Goblet Squat', sets: 4, reps: '8-12', rest: 90, notes: 'Slow' },
        { name: 'Dragon Walk', sets: 3, reps: '10', rest: null, notes: null },
      ],
    });
  });
  it('survives nonsense', () => {
    expect(proposedRoutine(null)).toEqual({ name: 'Massichat workout', description: '', exercises: [] });
    expect(proposedRoutine({ items: [null, 'squat', { exerciseName: '  ' }, { exerciseName: 'Plank', sets: 900, reps: { a: 1 }, restSeconds: -5 }] }).exercises)
      .toMatchObject([{ name: 'Plank', sets: 20, rest: null }]);
    expect(proposedRoutine({ items: [{ exerciseName: 'x'.repeat(300) }] }).exercises[0]!.name).toHaveLength(100);
  });
});

describe('asking for a workout', () => {
  it.each(['Give me a leg workout', 'Una rutina de piernas', 'Fes-me un entrenament', 'Una scheda per le gambe', 'Une séance de 30 minutes'])('%s', (m) => expect(asksForWorkout(m)).toBe(true));
  it.each(['How much protein do I need?', 'Is creatine safe?', 'My knee hurts'])('not: %s', (m) => expect(asksForWorkout(m)).toBe(false));
});
