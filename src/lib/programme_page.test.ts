import { describe, expect, it } from 'vitest';
import { isoWeeks, programmePath, shortText, withoutMarks } from './programme_page';

describe('programme page', () => {
  it('leaves the third party out of the address', () => {
    expect(programmePath('nasm-fat-loss-program')).toBe('/workout-log/programs/fat-loss-program');
    expect(programmePath('446d2007-9dcc-4677-97c7-91fdc8be3c28')).toBe('/workout-log/programs/spine-safe-strength');
    expect(programmePath('hiit-workout')).toBe('/workout-log/programs/hiit-workout');
  });
  it('shortens to the first paragraph and a whole word', () => {
    expect(shortText('Leg strength.\n\n**Position:** Baixos')).toBe('Leg strength.');
    expect(shortText('one two three four', 12)).toBe('one two…');
    expect(shortText('word '.repeat(80)).length).toBeLessThanOrEqual(155);
    expect(shortText('')).toBe('');
  });
  it('drops the bold marks', () => expect(withoutMarks('**Position:** Baixos')).toBe('Position: Baixos'));
  it('gives a length only when it is exact', () => {
    expect(isoWeeks('12 Weeks')).toBe('P12W');
    expect(isoWeeks('4-12 weeks')).toBeUndefined();
    expect(isoWeeks('8 days per cycle')).toBeUndefined();
  });
});
