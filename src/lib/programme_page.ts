/** Where a programme's page is, and its text in one short line: for lists, search engines and link previews. */

// Three stored ids begin with the name of a third party. The page answers without it (see next.config.js).
export const programmePath = (id: string): string => `/workout-log/programs/${id.replace(/^nasm-/, '')}`;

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
