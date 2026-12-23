// Draws a country as a picture: its outline from the map of this page, on one of the brand's grounds.

import { PALETTE } from '../palette';

type Ring = [number, number][];
interface Countries {
  features: { properties: { iso: string }; geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] } }[];
}

let asked: Promise<Countries> | undefined;
/** The same file the maps use, so it usually comes from the browser's own store */
export const countries = () =>
  (asked ??= fetch('/geo/europe_countries.geojson')
    .then((r) => (r.ok ? (r.json() as Promise<Countries>) : Promise.reject(new Error(`Map file: ${r.status}`))))
    .catch((e) => {
      asked = undefined;
      throw e;
    }));

const GROUNDS: [string, string, string][] = [
  [PALETTE.gold, '#E39A35', PALETTE.petrol],
  ['#3F8F7B', '#2A6B5D', PALETTE.cream],
  [PALETTE.track, PALETTE.trackDark, PALETTE.cream],
  [PALETTE.mist, '#94B2C6', PALETTE.petrol],
  [PALETTE.petrolLight, PALETTE.petrolMid, PALETTE.cream],
];

const area = (ring: Ring) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * y, 0) / 2);

export async function countryCard(iso: string, index: number, width = 768, height = 512): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const g = canvas.getContext('2d')!;
  const [from, to, ink] = GROUNDS[index % GROUNDS.length];
  const ground = g.createLinearGradient(0, 0, width * 0.4, height);
  ground.addColorStop(0, from);
  ground.addColorStop(1, to);
  g.fillStyle = ground;
  g.fillRect(0, 0, width, height);

  const shape = (await countries()).features.find((f) => f.properties.iso === iso)?.geometry;
  if (!shape) return canvas;
  const parts = (shape.type === 'Polygon' ? [shape.coordinates] : shape.coordinates).map((p) => p[0]);
  const largest = Math.max(...parts.map(area));
  // Islands far away or very small would make the country itself small
  const rings = parts.filter((p) => area(p) > largest * 0.02);
  const middle = (Math.max(...rings.flat().map((p) => p[1])) + Math.min(...rings.flat().map((p) => p[1]))) / 2;
  const flat = rings.map((r) => r.map(([x, y]) => [x * Math.cos((middle * Math.PI) / 180), -y]));
  const xs = flat.flat().map((p) => p[0]);
  const ys = flat.flat().map((p) => p[1]);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const k = Math.min((width * 0.8) / w, (height * 0.8) / h);
  g.translate((width - w * k) / 2, (height - h * k) / 2);
  g.beginPath();
  for (const ring of flat) {
    ring.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x - left) * k, (y - top) * k));
    g.closePath();
  }
  g.shadowColor = 'rgb(0 0 0 / .3)';
  g.shadowBlur = 24;
  g.shadowOffsetY = 10;
  g.lineJoin = 'round';
  g.fillStyle = ink;
  g.fill();
  return canvas;
}
