/** Where a programme's page is, and its text in one short line: for lists, search engines and link previews. */

import addresses from '@/data/programme_addresses.json';

// Thirteen stored ids are only a code; their address says what the programme is (see next.config.js).
const ADDRESSES: Record<string, string> = {
  ...addresses,
  // The same programme, imported twice: search engines are sent to one of them
  '17c68871-e476-44d7-b06a-e91830d3ab3b': addresses['cf536aed-36cb-4910-9779-883468e83fb5'],
};

// Three stored ids begin with the name of a third party. The page answers without it (see next.config.js).
export const programmePath = (id: string): string => `/workout-log/programs/${ADDRESSES[id] ?? id.replace(/^nasm-/, '')}`;

/** The descriptions were written with **bold** marks, which the page would show as asterisks. */
export const withoutMarks = (text: string): string => text.replace(/\*\*/g, '');

/** The first paragraph, cut after a whole word. */
export function shortText(text: string, most = 155): string {
  const first = withoutMarks(text).trim().split(/\n\s*\n/)[0]!.replace(/\s+/g, ' ').trim();
  if (first.length <= most) return first;
  return `${first.slice(0, most - 1).replace(/\s+\S*$/, '').replace(/[\s,;:.–-]+$/, '')}…`;
}

/** "12 weeks" → "P12W". Anything that is not one number of weeks has no exact length. */
export const isoWeeks = (duration: string): string | undefined => {
  const weeks = duration.trim().match(/^(\d+)\s*weeks?$/i)?.[1];
  return weeks && `P${weeks}W`;
};
