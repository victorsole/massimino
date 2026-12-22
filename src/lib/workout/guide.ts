/** How to do an exercise, as the guide shows it. */
export interface Guide {
  name: string;
  steps: string[];
  tips: string[];
  mistakes: string[];
  safety: string | null;
  pictures: string[];
  /** Films kept here or at an address that plays by itself */
  films: string[];
  /** Films on YouTube, Instagram or TikTok: they open there */
  links: { id: string; url: string; title: string }[];
}

/** The library writes one step a line, some with "Step:1" or "1." in front: the list numbers them itself. */
export function toSteps(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(/\r?\n+/)
    .map((line) => line.trim().replace(/^(?:step\s*:?\s*\d+\s*[:.)-]?\s*|\d+[.)]\s+)/i, ''))
    .filter(Boolean);
}

const FILM = /\.(mp4|webm|mov|m4v)(\?|$)/i;
const PICTURE = /\.(gif|jpe?g|png|webp|avif)(\?|$)/i;

/** Moving pictures first, because they show the whole movement; then in the order of the files, start to end. */
export function sortMedia(media: { id: string; url: string; title: string | null }[]): Pick<Guide, 'pictures' | 'films' | 'links'> {
  const unique = media.filter((m, i) => media.findIndex((n) => n.url === m.url) === i);
  const pictures = unique.filter((m) => PICTURE.test(m.url)).map((m) => m.url);
  const moving = (url: string) => (/\.gif(\?|$)/i.test(url) ? 0 : 1);
  return {
    pictures: pictures.sort((a, b) => moving(a) - moving(b) || a.localeCompare(b, 'en', { numeric: true })),
    films: unique.filter((m) => FILM.test(m.url)).map((m) => m.url),
    links: unique.filter((m) => !PICTURE.test(m.url) && !FILM.test(m.url)).map((m) => ({ id: m.id, url: m.url, title: m.title || new URL(m.url, 'https://massimino.fitness').hostname.replace(/^www\./, '') })),
  };
}

/** The picture for a list: never the page of a film, and one of our own before one that another site can take away. */
export function coverOf(urls: (string | null | undefined)[]): string | null {
  const { pictures } = sortMedia(urls.filter((url): url is string => Boolean(url)).map((url) => ({ id: url, url, title: null })));
  return pictures.find((url) => url.startsWith('/')) ?? pictures[0] ?? null;
}
