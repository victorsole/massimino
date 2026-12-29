import { describe, expect, it } from 'vitest';
import { EVENT_IDS, ROUNDS, judgeCount, judgeGuess, judgeMystery, judgePick, judgeSeries, ranked, type GuessRound, type PickRound } from './rounds';

const all = EVENT_IDS.flatMap((id) => ROUNDS[id].map((round, i) => ({ id, i, round })));

describe('the questions', () => {
  it.each(all)('$id $i has an answer, a source and no gaps', ({ round }) => {
    expect(round.source.url).toMatch(/^https:/);
    expect(JSON.stringify(round)).not.toMatch(/undefined|NaN|null/);
  });

  it.each(all.filter((r) => r.round.kind === 'pick'))('$id $i has one clear winner', ({ round }) => {
    const [first, second] = ranked((round as PickRound).choices);
    expect(first.value).toBeGreaterThan(second.value);
    expect(first.shown).not.toBe(second.shown);
  });

  it.each(all.filter((r) => r.round.kind === 'pick'))('$id $i does not give the answer away by its place', ({ round }) => {
    const r = round as PickRound;
    expect(new Set(r.choices.map((c) => c.iso)).size).toBe(r.choices.length);
    expect(r.choices[0].iso).not.toBe(ranked(r.choices)[0].iso);
  });

  it('the clues of a mystery country fit no other card', () => {
    for (const { round } of all) {
      if (round.kind !== 'mystery') continue;
      const target = round.choices.find((c) => c.iso === round.target)!;
      expect(round.choices.filter((c) => c.shown === target.shown)).toHaveLength(1);
    }
  });

  it('the years of the long run exist and never stand still', () => {
    for (const { round } of all) if (round.kind === 'series') round.points.slice(1).forEach((p, i) => expect(p.jobs).not.toBe(round.points[i].jobs));
  });
});

it('says only two years of falling jobs, as the series shows', () => {
  expect(ROUNDS['long-run'][0].fact).toContain('only two years: 2013 and 2020');
});

describe('the medals', () => {
  const pick = ROUNDS.sprint[0] as PickRound;
  const guess = { value: 44.7 } as GuessRound;
  it('goes by place', () => {
    expect(ranked(pick.choices).map((c) => judgePick(pick, c.iso))).toEqual(['gold', 'silver', 'bronze', null]);
    const tied = { ...pick, choices: [90, 50, 36, 36].map((value, i) => ({ iso: `C${i}`, name: `C${i}`, value, shown: `${value}%` })) };
    expect(tied.choices.map((c) => judgePick(tied, c.iso))).toEqual(['gold', 'silver', 'bronze', 'bronze']);
  });
  it('goes by distance', () => {
    expect([45, 47, 48, 51, 52, 57, 58].map((g) => judgeGuess(guess, g))).toEqual(['gold', 'gold', 'silver', 'silver', 'bronze', 'bronze', null]);
    expect([12, 13, 9, 8].map((g) => judgeCount({ gold: 12 } as never, g))).toEqual(['gold', 'silver', 'bronze', null]);
  });
  it('goes by clues and by right answers', () => {
    expect([1, 2, 3].map((n) => judgeMystery(true, n))).toEqual(['gold', 'silver', 'bronze']);
    expect(judgeMystery(false, 3)).toBeNull();
    expect([6, 5, 4, 3].map((n) => judgeSeries(n, 6))).toEqual(['gold', 'silver', 'bronze', null]);
  });
});
