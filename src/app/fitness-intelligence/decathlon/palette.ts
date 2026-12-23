// Colours for the canvases of the decathlon, which cannot read Tailwind classes.
// The stage is petrol in light and dark mode alike, so one set is enough.
export const PALETTE = {
  night: '#0F202C',
  petrol: '#1E3D52',
  petrolMid: '#2B5069',
  petrolLight: '#6489A3',
  mist: '#C1D3DF',
  cream: '#FBF8F2',
  gold: '#F2B544',
  silver: '#CBD5DB',
  bronze: '#C8804F',
  /** The red of an athletics track */
  track: '#A5432F',
  trackDark: '#85331F',
  water: '#2E9DB0',
} as const;

export const MEDAL_COLOUR = { gold: PALETTE.gold, silver: PALETTE.silver, bronze: PALETTE.bronze } as const;

export const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
