import { describe, expect, it } from 'vitest';
import { equipmentName, exerciseName, exerciseSteps, inWords, isFullGuide, muscleExercises, MUSCLES, muscleOf, musclePath } from './exercise_page';

describe('exercise pages', () => {
  it('gives every muscle an address that leads back to it', () => {
    for (const muscle of MUSCLES) expect(muscleOf(musclePath(muscle).split('/').pop()!)).toBe(muscle);
    expect(musclePath('lower back')).toBe('/exercises/muscles/lower-back');
    expect(muscleOf('back')).toBeUndefined();
  });
  it('puts back the dash the import lost', () => {
    expect(exerciseName('Bench Press   Powerlifting')).toBe('Bench Press - Powerlifting');
    expect(exerciseName('Single Leg Leg Extension ')).toBe('Single Leg Leg Extension');
  });
  it('names the exercises of a muscle the way people do', () => {
    expect(muscleExercises('shoulders')).toBe('shoulder exercises');
    expect(muscleExercises('chest')).toBe('chest exercises');
  });
  it('lists only real guides', () => {
    expect(isFullGuide(null)).toBe(false);
    expect(isFullGuide('Reach your left arm across your body.')).toBe(false);
    expect(isFullGuide(['one', 'two', 'three'].map((s) => `${s} ${'word '.repeat(30)}`).join('\n'))).toBe(true);
  });
  it('writes steps, equipment and lists the way people read them', () => {
    expect(exerciseSteps(' a \n\n b')).toEqual(['a', 'b']);
    expect(equipmentName('body only')).toBe('no equipment');
    expect(inWords(['chest', 'shoulders', 'triceps'])).toBe('chest, shoulders and triceps');
    expect(inWords(['chest'])).toBe('chest');
  });
});
