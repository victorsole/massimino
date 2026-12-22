import { describe, expect, it } from 'vitest';
import { fromRows, moved, toRows, without } from './routine';

const of = (name: string, more = {}) => ({ exerciseId: name.toLowerCase(), name, sets: 3, dose: '8-12', rest: '90 sec', notes: null, superset: null, ...more });
const short = (rows: ReturnType<typeof fromRows>) => rows.map((r) => [r.exerciseId, r.order, r.supersetGroup ?? null]);

describe('editing a routine', () => {
  it('gives back what it was given', () => {
    const rows = toRows([of('Squat', { notes: 'Slow', weight: '60' }), of('Curl', { superset: 'B' }), of('Dip', { superset: 'B', rest: null, dose: '0:30' })]);
    expect(rows.map((r) => [r.rest, r.joined])).toEqual([['1:30', false], ['1:30', true], ['', false]]);
    expect(fromRows(rows)).toEqual([
      { exerciseId: 'squat', order: 1, sets: 3, reps: '8-12', restTime: '90 sec', notes: 'Slow', weight: '60' },
      { exerciseId: 'curl', order: 2, sets: 3, reps: '8-12', restTime: '90 sec', isSuperset: true, supersetGroup: 'A' },
      { exerciseId: 'dip', order: 3, sets: 3, reps: '0:30', isSuperset: true, supersetGroup: 'A' },
    ]);
  });
  it('names each group apart, and forgets a link with nothing after it', () => {
    const rows = toRows(['A', 'B', 'C', 'D', 'E'].map((n) => of(n)));
    rows[0].joined = rows[2].joined = rows[4].joined = true;
    expect(short(fromRows(rows))).toEqual([['a', 1, 'A'], ['b', 2, 'A'], ['c', 3, 'B'], ['d', 4, 'B'], ['e', 5, null]]);
    rows[1].joined = true;
    expect(short(fromRows(rows)).map((r) => r[2])).toEqual(['A', 'A', 'A', 'A', null]);
  });
  it('moves an exercise, not past the ends', () => {
    const rows = toRows([of('A'), of('B')]);
    expect(moved(rows, 1, -1).map((r) => r.name)).toEqual(['B', 'A']);
    expect(moved(rows, 0, -1)).toBe(rows);
    expect(moved(rows, 1, 1)).toBe(rows);
  });
  it('never pairs up two exercises that were not back to back', () => {
    const rows = toRows([of('A'), of('B', { superset: 'A' }), of('C', { superset: 'A' }), of('D')]);
    const links = (list: typeof rows) => list.map((r) => r.name + (r.joined ? '+' : '')).join(' ');
    expect(links(rows)).toBe('A B+ C D');
    expect(links(moved(rows, 1, 1))).toBe('A C+ B D');
    expect(links(moved(rows, 1, -1))).toBe('B A C D');
    expect(links(moved(rows, 0, 1))).toBe('B A C D');
    expect(links(without(rows, 2))).toBe('A B D');
    expect(links(without(rows, 0))).toBe('B+ C D');
  });
  it('keeps sets between 1 and 20', () => {
    const rows = toRows([of('A'), of('B')]);
    rows[0].sets = '0';
    rows[1].sets = '300';
    expect(fromRows(rows).map((r) => r.sets)).toEqual([1, 20]);
  });
});
