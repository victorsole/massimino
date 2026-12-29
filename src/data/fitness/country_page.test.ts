import { describe, expect, it } from 'vitest';
import { ATLAS_RECORDS, LAYER_BY_ID } from './atlas_layers';
import { COUNTRIES, countryAnswers, countryOf, countryPath, countrySlug, extremes, inSentence, ordinal, rank } from './country_page';

describe('country pages', () => {
  it('gives each country one address that leads back to it', () => {
    const slugs = COUNTRIES.map((c) => countrySlug(c.name));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    for (const c of COUNTRIES) expect(countryOf(countryPath(c).split('/').pop()!)).toBe(c);
  });
  it('answers only with figures the country has', () => {
    for (const c of COUNTRIES) {
      const answers = countryAnswers(c);
      expect(answers.length).toBeGreaterThan(1);
      for (const a of answers) expect(`${a.question} ${a.answer}`).not.toMatch(/undefined|NaN|null/);
    }
  });
  it('ranks from the highest, with shared places', () => {
    const [name] = extremes(LAYER_BY_ID.get('penetration')!).highest;
    expect(rank(ATLAS_RECORDS.find((c) => c.name === name)!, 'penetration')!.place).toBe(1);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 40].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '40th']);
  });
  it('writes the article some names need', () => {
    expect(inSentence('Netherlands')).toBe('the Netherlands');
    expect(inSentence('Spain')).toBe('Spain');
  });
});
