import { describe, expect, it } from 'vitest';
import { ATLAS_LAYERS, LAYER_BY_ID } from './atlas_layers';
import { RANKINGS, openDataCsv, rankedCountries, rankingAnswer, rankingOf, rankingPath } from './ranking_page';

describe('ranking pages', () => {
  it('gives every measure one address that leads back to it', () => {
    expect(RANKINGS.map((r) => r.layer.id).sort()).toEqual(ATLAS_LAYERS.map((l) => l.id).sort());
    expect(new Set(RANKINGS.map((r) => r.slug)).size).toBe(RANKINGS.length);
    for (const r of RANKINGS) {
      expect(r.slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(rankingOf(rankingPath(r.layer.id).split('/').pop()!)).toBe(r);
      // The brand is added to the title, and about 60 characters are shown
      expect(r.title.length).toBeLessThanOrEqual(50);
    }
  });
  it('puts the highest first and shares equal places', () => {
    for (const { layer } of RANKINGS) {
      const rows = rankedCountries(layer);
      rows.forEach((row, i) => {
        if (i === 0) return expect(row.place).toBe(1);
        const before = rows[i - 1]!;
        expect(row.value).toBeLessThanOrEqual(before.value);
        expect(row.place).toBe(row.value === before.value ? before.place : i + 1);
      });
    }
  });
  it('answers in whole sentences, with a source', () => {
    for (const r of RANKINGS) {
      const { question, answer } = rankingAnswer(r);
      expect(question).toMatch(/\?$/);
      expect(answer).toContain(r.layer.source.name);
      expect(answer).not.toMatch(/undefined|NaN|null/);
    }
    // Countries with equal figures are all named
    expect(rankingAnswer(rankingOf('sport-jobs-growth')!).answer).toContain('Greece and Portugal share the highest');
    // Many countries won no medal: none of them is "the lowest"
    expect(rankingAnswer(rankingOf('olympic-medals')!).answer).not.toContain('The lowest');
  });
  it('keeps the quoted market figures out of the open file', () => {
    const lines = openDataCsv().trim().split('\n');
    const open = RANKINGS.filter((r) => r.layer.source.open);
    expect(lines).toHaveLength(1 + open.reduce((n, r) => n + rankedCountries(r.layer).length, 0));
    expect(openDataCsv()).not.toMatch(/EuropeActive|Deloitte/);
    expect(openDataCsv()).not.toContain(LAYER_BY_ID.get('penetration')!.label);
  });
});
