import { expect, it } from 'vitest';
import { better, parseMedals } from './score';

it('keeps the best medal of an event', () => {
  expect(better(undefined, 'bronze')).toBe('bronze');
  expect(better('silver', 'gold')).toBe('gold');
  expect(better('gold', 'bronze')).toBe('gold');
  expect(better('silver', null)).toBe('silver');
  expect(better(undefined, null)).toBeUndefined();
});

it('reads only medals of events that exist', () => {
  expect(parseMedals('{"sprint":"gold","chess":"gold","pool":"wood"}')).toEqual({ sprint: 'gold' });
  for (const broken of [null, '', 'null', '[]', '{', '"gold"']) expect(parseMedals(broken)).toEqual({});
});
