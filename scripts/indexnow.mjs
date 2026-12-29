// Tells Bing and the other IndexNow engines which pages changed. Run it after a release that
// changes public pages. Without --run it only shows what it would send.
//   node scripts/indexnow.mjs [--run] [part of an address, to send only those pages]
const SITE = 'https://massimino.fitness';
// Not a secret: it proves the site is ours because the same text is served at /{key}.txt
const KEY = 'eedc332d7675ed5a2d64ebbc9bbe7b14';

const run = process.argv.includes('--run');
const only = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? '';
const xml = await (await fetch(`${SITE}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((url) => url.includes(only));
console.log(`${urlList.length} pages, from ${urlList[0]} to ${urlList.at(-1)}`);
if (run && urlList.length) {
  const answer = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList }),
  });
  // 200 or 202 is received; 403 means the key file is not live yet
  console.log(answer.status, await answer.text());
}
