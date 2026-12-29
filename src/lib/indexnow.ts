// Tells Bing, Yandex and the other IndexNow engines (not Google) that public pages changed.
// Best effort: it never throws, and outside production it does nothing.

const HOST = 'massimino.fitness';
// Not a secret: it proves the site is ours because public/{key}.txt holds the same text.
// Change the two together.
export const INDEXNOW_KEY = 'eedc332d7675ed5a2d64ebbc9bbe7b14';
const WAIT = 5 * 60_000;
// Per server instance, which is enough at this size
const lastSent = new Map<string, number>();

export async function notifyIndexNow(urls: string[]): Promise<void> {
  if (process.env.VERCEL_ENV !== 'production') return;
  const now = Date.now();
  for (const [url, at] of lastSent) if (now - at >= WAIT) lastSent.delete(url);
  // One address on another host makes the engines refuse the whole list
  const urlList = [...new Set(urls)].filter((url) => URL.canParse(url) && new URL(url).host === HOST && !lastSent.has(url));
  if (!urlList.length) return;
  for (const url of urlList) lastSent.set(url, now);
  try {
    const answer = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: INDEXNOW_KEY, keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`, urlList }),
      signal: AbortSignal.timeout(10_000),
    });
    console.log(`IndexNow: ${answer.status} for ${urlList.length} page(s), first ${urlList[0]}`);
  } catch (error) {
    console.warn('IndexNow: not sent', error);
  }
}
