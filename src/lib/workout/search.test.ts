import { describe, expect, it } from 'vitest';
import { equipmentOf, searchLibrary } from './search';

const ex = (name: string, muscles: string[] = [], equipment: string[] = [], lastDone: string | null = null) =>
  ({ id: name, name, muscles, equipment, image: null, lastDone });
const all = [
  ex('Barbell Bench Press', ['chest', 'triceps'], ['barbell']),
  ex('Close-Grip Bench Press', ['triceps', 'chest'], ['barbell']),
  ex('Incline Dumbbell Bench Press', ['chest'], ['dumbbell']),
  ex('Pull-up', ['lats'], ['body_only']),
  ex('Plank', ['abdominals'], ['Bodyweight'], '2026-12-01'),
];
const names = (query: string, muscle = '', equipment = '') => searchLibrary(all, { query, muscle, equipment }).map((e) => e.name);

describe('searching the library', () => {
  it('takes words in any order and cut short', () => expect(names('bench inc')).toEqual(['Incline Dumbbell Bench Press']));
  it('finds hyphenated names written together', () => expect(names('pullup')).toEqual(['Pull-up']));
  it('puts recent exercises first', () => expect(names('')[0]).toBe('Plank'));
  it('puts the exercises for that muscle before those that help', () => expect(names('', 'Triceps')).toEqual(['Close-Grip Bench Press', 'Barbell Bench Press']));
  it('knows both ways to write bodyweight', () => expect(names('', '', 'Bodyweight')).toEqual(['Plank', 'Pull-up']));
  it('finds nothing for nonsense', () => expect(names('zzz')).toEqual([]));
  it('reads equipment', () => expect(equipmentOf(['body_only', 'Bodyweight', 'other', 'exercise_ball'])).toEqual(['Bodyweight', 'Stability ball']));
  it('finds a muscle by any of its names', () => expect(names('pecs')).toEqual(['Barbell Bench Press', 'Close-Grip Bench Press', 'Incline Dumbbell Bench Press']));
});
