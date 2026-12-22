import { describe, expect, it } from 'vitest';
import { bodyForDisplay, bodyProblem, bodyToStore, sevenDayAverage } from './body';

describe('body measurements', () => {
  it('keeps kilograms and centimetres, shows pounds and inches', () => {
    expect(bodyToStore('weight', 180, 'lbs')).toBe(81.65);
    expect(bodyForDisplay('weight', 81.65, 'lbs')).toBe(180);
    expect(bodyForDisplay('waist', bodyToStore('waist', 32, 'lbs'), 'lbs')).toBe(32);
    expect(bodyToStore('fat', 15.2, 'lbs')).toBe(15.2);
  });
  it('notices typing mistakes', () => {
    expect(bodyProblem('weight', 784)).toBeTruthy();
    expect(bodyProblem('weight', 78.4)).toBeNull();
    expect(bodyProblem('fat', 152)).toBeTruthy();
  });
  it('averages by days, not by entries', () => {
    const points = [{ day: '2026-12-01', value: 80 }, { day: '2026-12-02', value: 82 }, { day: '2026-12-20', value: 78 }];
    expect(sevenDayAverage(points)).toEqual([80, 81, 78]);
  });
});
