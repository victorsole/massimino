/** Which plates to put on each side of the bar. */

export interface PlateResult {
  /** Plates for one side, heaviest first. */
  side: number[];
  /** What cannot be reached with these plates, over both sides. 0 when it adds up exactly. */
  missing: number;
}

export const PLATES = {
  kg: { bar: 20, bars: [20, 15, 10, 7], plates: [25, 20, 15, 10, 5, 2.5, 1.25] },
  lbs: { bar: 45, bars: [45, 35, 25, 15], plates: [45, 35, 25, 10, 5, 2.5] },
} as const;

export function platesFor(total: number, bar: number, plates: readonly number[]): PlateResult {
  // Whole hundredths: 0.1 + 0.2 must not leave a crumb
  let left = Math.round(((total - bar) / 2) * 100);
  const side: number[] = [];
  if (left <= 0) return { side, missing: 0 };
  for (const plate of [...plates].sort((a, b) => b - a)) {
    const size = Math.round(plate * 100);
    while (size > 0 && left >= size) {
      side.push(plate);
      left -= size;
    }
  }
  return { side, missing: (left * 2) / 100 };
}

/** "2 × 20, 1 × 2.5" */
export function describePlates(side: number[]): string {
  const counts = new Map<number, number>();
  side.forEach((p) => counts.set(p, (counts.get(p) ?? 0) + 1));
  return Array.from(counts, ([plate, n]) => `${n} × ${plate}`).join(', ');
}
