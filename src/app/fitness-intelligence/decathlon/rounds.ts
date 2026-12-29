// The questions of the data decathlon. Every answer is read from the datasets of this page
// (atlas_layers.ts and sport_europe.ts): nothing here states a figure of its own.

import { ATLAS_RECORDS, LAYER_BY_ID, formatLayerValue, type AtlasLayer } from '@/data/fitness/atlas_layers';
import { EU_SPORT_EMPLOYMENT_SERIES, SPORT_EUROPE, SPORT_EUROPE_META } from '@/data/fitness/sport_europe';

export type Medal = 'gold' | 'silver' | 'bronze';
export const EVENT_IDS = ['sprint', 'headline', 'crowd', 'long-run', 'postcards', 'mystery', 'plates', 'lap', 'pool', 'medals'] as const;
export type EventId = (typeof EVENT_IDS)[number];

export interface Source {
  name: string;
  url: string;
  year: string;
}
export interface Choice {
  iso: string;
  name: string;
  value: number;
  shown: string;
}
interface Base {
  question: string;
  /** Said once the visitor has answered */
  fact: string;
  source: Source;
  /** The atlas layer that shows the same figures on the map */
  layerId?: string;
}
export interface PickRound extends Base {
  kind: 'pick';
  measure: string;
  choices: Choice[];
}
export interface GuessRound extends Base {
  kind: 'guess';
  /** Text before and after the number */
  before: string;
  after: string;
  value: number;
}
export interface MysteryRound extends Base {
  kind: 'mystery';
  choices: Choice[];
  target: string;
  clues: string[];
}
export interface SeriesRound extends Base {
  kind: 'series';
  points: { year: number; jobs: number }[];
}
export interface CountRound extends Base {
  kind: 'count';
  country: string;
  gold: number;
  silver: number;
  bronze: number;
}
export type Round = PickRound | GuessRound | MysteryRound | SeriesRound | CountRound;

const layer = (id: string): AtlasLayer => LAYER_BY_ID.get(id)!;
const sourceOf = (id: string): Source => layer(id).source;
const record = (iso: string) => ATLAS_RECORDS.find((r) => r.iso_code === iso)!;

/** "the Netherlands", as it reads inside a sentence */
export const called = (name: string) => (/^(Netherlands|United Kingdom)$/.test(name) ? `the ${name}` : name);
const starting = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function choice(iso: string, layerId: string): Choice {
  const r = record(iso);
  const value = r.values[layerId]!;
  return { iso, name: r.name, value, shown: formatLayerValue(layer(layerId), value) };
}

export const ranked = (choices: Choice[]): Choice[] => [...choices].sort((a, b) => b.value - a.value);

function pick(layerId: string, isos: string, question: string, measure: string): PickRound {
  const choices = isos.split(' ').map((iso) => choice(iso, layerId));
  const [first, second, third, fourth] = ranked(choices);
  // Two countries can share the third place: then both are named
  const thirds = fourth?.value === third.value ? `${called(third.name)} and ${called(fourth.name)} (${third.shown} each)` : `${called(third.name)} (${third.shown})`;
  return {
    kind: 'pick',
    question,
    measure,
    choices,
    layerId,
    source: sourceOf(layerId),
    fact: starting(`${called(first.name)} comes first: ${first.shown} ${measure}. Then ${called(second.name)} (${second.shown}) and ${thirds}.`),
  };
}

function guess(value: number, question: string, before: string, after: string, layerId: string, fact: string): GuessRound {
  return { kind: 'guess', value, question, before, after, layerId, fact, source: sourceOf(layerId) };
}

/** "38 in 100", from 38.4 */
export const inHundred = (value: number) => Math.round(value);

const eu = SPORT_EUROPE_META.participation;
const pct = (iso: string, layerId: string) => record(iso).values[layerId]!;

function guessCountry(iso: string, layerId: string, question: (name: string) => string, after: string): GuessRound {
  const c = choice(iso, layerId);
  const ref = layer(layerId).reference!;
  return guess(c.value, question(called(c.name)), `In ${called(c.name)},`, after, layerId, `The figure is ${c.shown}. The EU average is ${formatLayerValue(layer(layerId), ref.value)}.`);
}

function mystery(target: string, isos: string): MysteryRound {
  const r = record(target);
  const say = (id: string) => formatLayerValue(layer(id), r.values[id]!);
  return {
    kind: 'mystery',
    question: 'Which country is this?',
    choices: isos.split(' ').map((iso) => choice(iso, 'regular_sport')),
    target,
    clues: [
      `${say('regular_sport')} of its adults exercise at least once a week.`,
      `It won ${say('medals')} medals at the Paris 2024 Olympic Games.`,
      `Its fitness market is worth ${say('market_size')} a year.`,
    ],
    layerId: 'regular_sport',
    source: sourceOf('regular_sport'),
    fact: `It is ${called(r.name)}: ${say('regular_sport')} exercise weekly, ${say('medals')} medals in Paris, and a fitness market of ${say('market_size')}.`,
  };
}

function longRun(years: number[]): SeriesRound {
  const points = years.map((year) => ({ year, jobs: EU_SPORT_EMPLOYMENT_SERIES.find((p) => p.year === year)!.jobs_thousands }));
  const [first, last] = [points[0], points[points.length - 1]];
  const falls = EU_SPORT_EMPLOYMENT_SERIES.filter((p, i, all) => i > 0 && p.jobs_thousands < all[i - 1].jobs_thousands).map((p) => p.year);
  return {
    kind: 'series',
    question: 'Did the number of people who work in sport in the EU go up or down?',
    points,
    source: sourceOf('sport_jobs'),
    layerId: 'sport_jobs',
    fact: `From ${jobsShown(first.jobs)} people in ${first.year} to ${jobsShown(last.jobs)} in ${last.year}. It fell in only two years: ${falls.join(' and ')}.`,
  };
}
export const jobsShown = (thousands: number) => `${(thousands / 1000).toFixed(2)} million`;

function count(iso: string): CountRound {
  const { name, olympics } = SPORT_EUROPE.find((c) => c.iso_code === iso)!;
  return {
    kind: 'count',
    question: `All the medals ${called(name)} won at Paris 2024 are floating here. How many are gold?`,
    country: name,
    gold: olympics.gold,
    silver: olympics.silver,
    bronze: olympics.bronze,
    source: sourceOf('medals'),
    layerId: 'medals',
    fact: starting(`${called(name)} won ${olympics.total} medals: ${olympics.gold} gold, ${olympics.silver} silver and ${olympics.bronze} bronze.`),
  };
}

const never = 'in 100 adults never exercise or play sport.';
const weekly = 'in 100 adults exercise at least once a week.';
const noTime = 'in 100 adults say they have no time for more sport.';
const member = 'in 100 active adults belong to a fitness centre.';

export const ROUNDS: Record<EventId, Round[]> = {
  sprint: [
    pick('regular_sport', 'ES FI PL IE', 'Where do the most adults exercise at least once a week?', 'exercise weekly'),
    pick('who_guideline', 'IT DE SE FR', 'Where do the most adults meet the activity guideline of the World Health Organization?', 'meet the guideline'),
    pick('sport_emp_share', 'DE SE ES RO', 'Where is the largest share of all jobs in sport?', 'of all jobs'),
    pick('trains_at_fc', 'FR SE PT DE', 'Of the people who are active, where do most train in a gym?', 'train in a gym'),
  ],
  headline: [
    guess(eu.eu27_never_pct, 'Make the sentence true.', 'In the EU,', never, 'never', `The figure is ${eu.eu27_never_pct}%. In Finland it is ${pct('FI', 'never')}%, in Portugal ${pct('PT', 'never')}%.`),
    guessCountry('SE', 'never', () => 'Make the sentence true.', never),
    guessCountry('PT', 'never', () => 'Make the sentence true.', never),
    guess(eu.eu27_active_fitness_centre_member_pct, 'Make the sentence true.', 'In the EU,', member, 'fitness_member', `The figure is ${eu.eu27_active_fitness_centre_member_pct}%, from a survey. In Sweden it is ${pct('SE', 'fitness_member')}%.`),
  ],
  crowd: [
    guess(eu.eu27_regular_pct, 'These are 100 adults in the EU. How many exercise at least once a week?', 'In the EU,', weekly, 'regular_sport', `The figure is ${eu.eu27_regular_pct}%: ${eu.eu27_men_pct}% of men and ${eu.eu27_women_pct}% of women.`),
    guessCountry('FI', 'regular_sport', (n) => `These are 100 adults in ${n}. How many exercise at least once a week?`, weekly),
    guessCountry('NL', 'fitness_member', (n) => `These are 100 adults in ${n} who are active. How many belong to a fitness centre?`, member),
    guessCountry('GR', 'never', (n) => `These are 100 adults in ${n}. How many never exercise or play sport?`, never),
  ],
  'long-run': [longRun([2011, 2012, 2013, 2016, 2019, 2020, 2025])],
  postcards: [
    pick('fitness_member', 'FR ES NL GR IT', 'Of the people who are active, where do most belong to a fitness centre?', 'belong to a fitness centre'),
    pick('never', 'NL IT FR GR ES', 'Where do the most adults never exercise or play sport?', 'never exercise'),
    pick('sport_jobs', 'GR NL ES IT FR', 'Where do the most people work in sport?', 'people work in sport'),
    pick('no_time', 'ES FR GR IT NL', 'Where do the most adults say they have no time for sport?', 'say they have no time'),
  ],
  mystery: [mystery('NL', 'IT SE NL HU FR IE PT DE'), mystery('HU', 'FR HU NL PL SE ES IT IE'), mystery('IE', 'DE NL IE PT SE IT HU ES'), mystery('IT', 'ES IT FR DE PL HU NL SE')],
  plates: [
    pick('market_size', 'ES FR DE IT NL', 'Each plate is a national fitness market. Which one is the heaviest?', 'a year'),
    pick('members', 'NL ES PL DE FR', 'Each plate is a country and its gym members. Which one is the heaviest?', 'gym members'),
    pick('medals', 'DE NL IT FR GB', 'Each plate is a country and its medals at Paris 2024. Which one is the heaviest?', 'medals'),
  ],
  lap: [
    pick('medals_per_million', 'FR IT HU DE IE SE', 'Run to the country that won the most medals at Paris 2024 for its size.', 'medals per million people'),
    pick('gender_gap', 'FI NL FR IE DK SE', 'Run to the country with the largest gap between men and women in weekly exercise in 2022.', 'between men and women'),
    pick('youth_share', 'IT DE FI ES HU PL', 'Run to the country with the largest share of sport workers under 30.', 'are aged 15 to 29'),
  ],
  pool: [
    guess(eu.eu27_barrier_no_time_pct, 'How many adults in the EU say they have no time for more sport? Fill the pool.', 'In the EU,', noTime, 'no_time', `The figure is ${eu.eu27_barrier_no_time_pct}%. ${eu.eu27_barrier_no_motivation_pct}% say they lack motivation and ${eu.eu27_barrier_cost_pct}% say it costs too much.`),
    guessCountry('DE', 'youth_share', (n) => `How many of the people who work in sport in ${n} are aged 15 to 29? Fill the pool.`, 'in 100 sport workers are aged 15 to 29.'),
    guessCountry('IS', 'who_guideline', (n) => `How many adults in ${n} meet the activity guideline of the World Health Organization? Fill the pool.`, 'in 100 adults meet the guideline.'),
  ],
  medals: [count('DE'), count('NL'), count('IT'), count('HU')],
};

// ---- Judging

/** First choice of all is gold, second silver, third bronze. Equal figures earn the same medal. */
export function judgePick(round: PickRound, iso: string): Medal | null {
  const picked = round.choices.find((c) => c.iso === iso)!;
  const place = round.choices.filter((c) => c.value > picked.value).length;
  return (['gold', 'silver', 'bronze'] as const)[place] ?? null;
}

const within = (off: number, [gold, silver, bronze]: [number, number, number]): Medal | null =>
  off <= gold ? 'gold' : off <= silver ? 'silver' : off <= bronze ? 'bronze' : null;

export const judgeGuess = (round: GuessRound, guessed: number) => within(Math.abs(inHundred(round.value) - guessed), [2, 6, 12]);
export const judgeCount = (round: CountRound, guessed: number) => within(Math.abs(round.gold - guessed), [0, 1, 3]);
/** One clue used is gold, two silver, three bronze */
export const judgeMystery = (found: boolean, clues: number): Medal | null => (found ? ((['gold', 'silver', 'bronze'] as const)[clues - 1] ?? null) : null);
export const judgeSeries = (right: number, questions: number) => within(questions - right, [0, 1, 2]);
