// src/data/fitness/country_page.ts
//
// The page of one country on /fitness-intelligence/{country}: its address, where it stands and its
// figures in plain sentences. Nothing is created here: every value comes from the atlas records.

import { ATLAS_RECORDS, LAYER_BY_ID, formatLayerValue, type AtlasLayer, type AtlasRecord } from './atlas_layers';
import { SPORT_EUROPE, SPORT_EUROPE_META } from './sport_europe';
import { EUROPE_TOTALS } from '@/types/fitness_data';

/** Fewer figures than this do not make a page. */
const ENOUGH = 6;

export const countrySlug = (name: string): string =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');

export const COUNTRIES: AtlasRecord[] = ATLAS_RECORDS.filter((c) => Object.keys(c.values).length >= ENOUGH);

export const countryPath = (country: AtlasRecord): string => `/fitness-intelligence/${countrySlug(country.name)}`;
export const countryOf = (slug: string): AtlasRecord | undefined => COUNTRIES.find((c) => countrySlug(c.name) === slug);

/** "the Netherlands", as it reads inside a sentence */
export const inSentence = (name: string): string => (/^(Netherlands|United Kingdom)$/.test(name) ? `the ${name}` : name);

/** Place among the countries with a figure, highest first. Equal figures share the place. */
export function rank(country: AtlasRecord, layerId: string): { place: number; of: number } | null {
  const value = country.values[layerId];
  if (value === undefined) return null;
  const all = ATLAS_RECORDS.flatMap((c) => c.values[layerId] ?? []);
  return { place: all.filter((v) => v > value).length + 1, of: all.length };
}

export function ordinal(n: number): string {
  const end = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${end}`;
}

const people = (millions: number): string =>
  millions >= 1 ? `${millions.toLocaleString('en-GB', { maximumFractionDigits: 2 })} million` : Math.round(millions * 1e6).toLocaleString('en-GB');

const show = (id: string, value: number): string => formatLayerValue(LAYER_BY_ID.get(id)!, value);
const reference = (id: string): string => {
  const { value } = LAYER_BY_ID.get(id)!.reference!;
  return show(id, value);
};
const euros = (millions: number): string =>
  millions >= 1000 ? `€${(millions / 1000).toLocaleString('en-GB', { maximumFractionDigits: 1 })} billion` : `€${millions.toLocaleString('en-GB')} million`;

/** A figure as it reads inside a sentence: "12.36 million people", "15 points" */
export function inWords(layer: AtlasLayer, value: number): string {
  if (layer.id === 'medals') return `${value} ${value === 1 ? 'medal' : 'medals'}`;
  if (layer.id === 'medals_per_million') return `${formatLayerValue(layer, value)} medals per million people`;
  switch (layer.unit) {
    case 'M':
      return `${people(value)} people`;
    case 'k':
      return `${Math.round(value * 1000).toLocaleString('en-GB')} people`;
    case '€M':
      return euros(value);
    case 'pts':
      return `${value.toLocaleString('en-GB')} points`;
    default:
      return formatLayerValue(layer, value);
  }
}

export interface Answer {
  question: string;
  answer: string;
}

/** Said without "up" or "down": about 1,000 people answer in each country, so a point or two is not a change. */
function in2022(country: AtlasRecord): string {
  return `${Math.round(SPORT_EUROPE.find((c) => c.iso_code === country.iso_code)!.survey_2022!.regular_pct)}% in 2022`;
}

/** The questions the figures of this country can answer. */
export function countryAnswers(country: AtlasRecord): Answer[] {
  const v = country.values;
  const name = inSentence(country.name);
  const answers: Answer[] = [];
  const add = (question: string, answer: string) => answers.push({ question, answer });

  if (v.members !== undefined && v.penetration !== undefined) {
    add(
      `How many people in ${name} have a gym membership?`,
      `About ${people(v.members)} people, or ${show('penetration', v.penetration)} of the population. The European average is ${reference('penetration')}. (EuropeActive/Deloitte and national bodies, FY2024 to FY2025.)`,
    );
  }
  if (v.market_size !== undefined) {
    add(
      `How big is the fitness market in ${name}?`,
      `About ${euros(v.market_size)} a year.${v.cagr !== undefined ? ` Membership is expected to grow by ${show('cagr', v.cagr)} a year.` : ''} (EuropeActive/Deloitte and national bodies, FY2024 to FY2025.)`,
    );
  }
  if (v.regular_sport !== undefined && v.never !== undefined) {
    add(
      `How many people in ${name} exercise every week?`,
      `${show('regular_sport', v.regular_sport)} of adults exercise or play sport at least once a week (${in2022(country)}). The EU figure is ${reference('regular_sport')}. ${show('never', v.never)} never do. (Special Eurobarometer 574, 2026.)`,
    );
  }
  if (v.who_guideline !== undefined) {
    add(
      `How many adults in ${name} meet the WHO activity guideline?`,
      `${show('who_guideline', v.who_guideline)} do enough aerobic and muscle-strengthening activity, against ${reference('who_guideline')} in the EU. (Eurostat, ${country.iso_code === 'GB' ? '2014' : '2019'} survey.)`,
    );
  }
  if (v.sport_jobs !== undefined && v.sport_emp_share !== undefined) {
    const unsure = SPORT_EUROPE.find((c) => c.iso_code === country.iso_code)?.employment?.low_reliability;
    add(
      `How many people work in sport in ${name}?`,
      `About ${Math.round(v.sport_jobs * 1000).toLocaleString('en-GB')} people, or ${show('sport_emp_share', v.sport_emp_share)} of all jobs. The EU share is ${reference('sport_emp_share')}. (Eurostat, 2025${unsure ? '; Eurostat marks this figure as less reliable' : ''}.)`,
    );
  }
  if (v.medals !== undefined) {
    add(
      `How many medals did ${name} win at the Paris 2024 Olympics?`,
      v.medals === 0
        ? 'None. (Paris 2024 medal results.)'
        : `${v.medals} ${v.medals === 1 ? 'medal' : 'medals'}${v.medals_per_million !== undefined ? `, or ${show('medals_per_million', v.medals_per_million)} for every million people` : ''}. (Paris 2024 medal results and Eurostat population.)`,
    );
  }
  return answers;
}

/** The questions the figures answer for Europe as a whole. */
export function europeAnswers(): Answer[] {
  const layer = (id: string) => extremes(LAYER_BY_ID.get(id)!);
  const [gym, weekly, jobs, medals] = [layer('penetration'), layer('regular_sport'), layer('sport_emp_share'), layer('medals_per_million')];
  return [
    {
      question: 'How many people in Europe have a gym membership?',
      answer: `About ${people(EUROPE_TOTALS.total_members / 1e6)} people, or ${show('penetration', EUROPE_TOTALS.average_penetration)} of the population. (EuropeActive/Deloitte, FY2025.)`,
    },
    {
      question: 'Which European country has the highest gym penetration?',
      answer: `${gym.highest[0]}, where ${gym.highest[1]} of the population holds a gym membership. The lowest is ${inSentence(gym.lowest[0])}, with ${gym.lowest[1]}. (EuropeActive/Deloitte and national bodies, FY2024 to FY2025.)`,
    },
    {
      question: 'How big is the European fitness market?',
      answer: `About ${euros(EUROPE_TOTALS.total_market_eur / 1e6)} a year. (EuropeActive/Deloitte, FY2025.)`,
    },
    {
      question: 'How many Europeans exercise every week?',
      answer: `${reference('regular_sport')} of adults in the EU exercise or play sport at least once a week, up from ${Math.round(SPORT_EUROPE_META.survey_2022.eu27_regular_pct)}% in 2022, and ${reference('never')} never do. ${weekly.highest[0]} has the highest share (${weekly.highest[1]}) and ${inSentence(weekly.lowest[0])} the lowest (${weekly.lowest[1]}). (Special Eurobarometer 574, 2026.)`,
    },
    {
      question: 'How many people work in sport in the EU?',
      answer: `About ${people(SPORT_EUROPE_META.employment.eu27_jobs_thousands / 1000)} people, or ${reference('sport_emp_share')} of all jobs. Among the countries with figures, ${inSentence(jobs.highest[0])} has the highest share (${jobs.highest[1]}). (Eurostat, 2025.)`,
    },
    {
      question: 'Which European country won the most medals for its size at Paris 2024?',
      answer: `${medals.highest[0]}, with ${medals.highest[1]} medals for every million people. (Paris 2024 medal results and Eurostat population.)`,
    },
  ];
}

/** The highest and the lowest country of a layer, as [name, value as text] */
export function extremes(layer: AtlasLayer): { highest: [string, string]; lowest: [string, string] } {
  const rows = ATLAS_RECORDS.filter((c) => c.values[layer.id] !== undefined).sort((a, b) => b.values[layer.id]! - a.values[layer.id]!);
  const text = (c: AtlasRecord): [string, string] => [c.name, formatLayerValue(layer, c.values[layer.id]!)];
  return { highest: text(rows[0]!), lowest: text(rows[rows.length - 1]!) };
}
