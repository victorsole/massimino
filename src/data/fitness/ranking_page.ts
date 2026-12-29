// src/data/fitness/ranking_page.ts
//
// The page of one measure on /fitness-intelligence/rankings/{measure}: every country that has the
// figure, from the highest to the lowest. Every value comes from the atlas records.

import { ATLAS_RECORDS, LAYER_BY_ID, type AtlasLayer, type AtlasRecord } from './atlas_layers';
import { inSentence, inWords, type Answer } from './country_page';

/** Address and title of each measure, in the words people search with */
const PAGES: Record<string, { slug: string; title: string }> = {
  penetration: { slug: 'gym-membership-by-country', title: 'Gym Membership Rates in Europe by Country' },
  members: { slug: 'number-of-gym-members', title: 'Number of Gym Members in Europe by Country' },
  market_size: { slug: 'fitness-market-size', title: 'Fitness Market Size in Europe by Country' },
  cagr: { slug: 'gym-membership-growth', title: 'Gym Membership Growth in Europe by Country' },
  regular_sport: { slug: 'weekly-exercise', title: 'Weekly Exercise in the EU by Country' },
  never: { slug: 'people-who-never-exercise', title: 'People Who Never Exercise in the EU by Country' },
  gender_gap: { slug: 'exercise-gender-gap', title: 'Exercise Gender Gap in the EU by Country, 2022' },
  fitness_member: { slug: 'fitness-centre-members-survey', title: 'Active People Who Belong to a Gym, by EU Country' },
  trains_at_fc: { slug: 'active-people-who-train-in-a-gym', title: 'Active People Who Train in a Gym, by EU Country' },
  no_time: { slug: 'no-time-for-sport', title: 'No Time for Sport: the EU by Country' },
  who_guideline: { slug: 'who-activity-guideline', title: 'Who Meets the WHO Activity Guideline, by Country' },
  sport_emp_share: { slug: 'sport-jobs-share', title: 'Sport Jobs as a Share of Employment by Country' },
  sport_jobs: { slug: 'number-of-sport-jobs', title: 'Number of Sport Jobs in Europe by Country' },
  sport_emp_change: { slug: 'sport-jobs-growth', title: 'Growth of Sport Jobs in Europe Since 2011' },
  youth_share: { slug: 'young-sport-workers', title: 'Young People in Sport Jobs in Europe by Country' },
  medals_per_million: { slug: 'olympic-medals-per-capita', title: 'Paris 2024 Medals per Capita in Europe' },
  medals: { slug: 'olympic-medals', title: 'Paris 2024 Medals in Europe by Country' },
};

export interface Ranking {
  layer: AtlasLayer;
  slug: string;
  title: string;
}

export const RANKINGS: Ranking[] = Object.entries(PAGES).map(([id, page]) => ({ layer: LAYER_BY_ID.get(id)!, ...page }));

const PATH_BY_LAYER = new Map(RANKINGS.map((r) => [r.layer.id, `/fitness-intelligence/rankings/${r.slug}`]));
export const rankingPath = (layerId: string): string => PATH_BY_LAYER.get(layerId)!;
export const rankingOf = (slug: string): Ranking | undefined => RANKINGS.find((r) => r.slug === slug);

export interface RankedCountry {
  country: AtlasRecord;
  value: number;
  place: number;
}

/** Highest first. Equal figures share the place. */
export function rankedCountries(layer: AtlasLayer): RankedCountry[] {
  const rows = ATLAS_RECORDS.flatMap((country) => {
    const value = country.values[layer.id];
    return value === undefined ? [] : [{ country, value }];
  }).sort((a, b) => b.value - a.value);
  return rows.map((row) => ({ ...row, place: rows.findIndex((r) => r.value === row.value) + 1 }));
}

/** The question of the measure, answered in a few sentences that make sense on their own. */
export function rankingAnswer({ layer }: Ranking): Answer {
  const rows = rankedCountries(layer);
  const first = rows[0]!;
  const last = rows[rows.length - 1]!;
  const named = (row: RankedCountry) => `${inSentence(row.country.name)} (${inWords(layer, row.value)})`;
  // Countries with equal figures share a place, so all of them are named
  const top = rows.filter((row) => row.place === 1).map((row) => inSentence(row.country.name));
  const next = rows.filter((row) => row.place > 1 && row.place <= 3).map(named);
  const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
  const parts = [
    `Of the ${rows.length} European countries with a figure, ${list(top)} ${top.length > 1 ? 'share' : 'has'} the highest, ${inWords(layer, first.value)}${next.length ? `, followed by ${list(next)}` : ''}.`,
  ];
  // Several countries can share the last place: then none of them is "the lowest"
  if (rows[rows.length - 2]!.value !== last.value) parts.push(`The lowest is ${named(last)}.`);
  if (layer.reference) {
    parts.push(`${layer.reference.label === 'EU27' ? 'The figure for the whole EU is' : 'The European average is'} ${inWords(layer, layer.reference.value)}.`);
  }
  parts.push(`(${layer.source.name}, ${layer.source.year}.)`);
  return { question: layer.question, answer: parts.join(' ') };
}

const cell = (value: string | number): string => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The figures anyone may copy, one per line and each with its source. The market report is not open. */
export function openDataCsv(): string {
  const head = ['iso_code', 'country', 'measure', 'value', 'unit', 'period', 'source', 'source_url', 'licence'];
  const lines = RANKINGS.filter((r) => r.layer.source.open).flatMap(({ layer }) =>
    rankedCountries(layer).map(({ country, value }) => [
      country.iso_code, country.name, layer.label, value, layer.unit, layer.source.year, layer.source.name, layer.source.url, layer.source.licence,
    ]),
  );
  return [head, ...lines].map((line) => line.map(cell).join(',')).join('\n') + '\n';
}

