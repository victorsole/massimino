/** Body measurements. Stored in kilograms, per cent and centimetres; shown in the person's own units. */
import { fromKg, KG_PER_LB, type WeightPreference } from '@/lib/units';

export const BODY_MEASURES = {
  weight: 'Weight', fat: 'Body fat', waist: 'Waist', chest: 'Chest', hips: 'Hips', arm: 'Upper arm', thigh: 'Thigh',
} as const;
export type BodyMeasure = keyof typeof BODY_MEASURES;
/** The ones kept as circumferences. */
export const GIRTHS = ['waist', 'chest', 'hips', 'arm', 'thigh'] as const;

const CM_PER_INCH = 2.54;

export const bodyUnit = (measure: BodyMeasure, preference: WeightPreference): string =>
  measure === 'weight' ? preference : measure === 'fat' ? '%' : preference === 'lbs' ? 'in' : 'cm';

export function bodyForDisplay(measure: BodyMeasure, value: number, preference: WeightPreference): number {
  const shown = measure === 'weight' ? fromKg(value, preference) : measure === 'fat' || preference === 'kg' ? value : value / CM_PER_INCH;
  return Math.round(shown * 10) / 10;
}

export function bodyToStore(measure: BodyMeasure, typed: number, preference: WeightPreference): number {
  const stored = preference === 'kg' || measure === 'fat' ? typed : measure === 'weight' ? typed * KG_PER_LB : typed * CM_PER_INCH;
  return Math.round(stored * 100) / 100;
}

/** What a person can be. Outside it, it is a typing mistake. */
export function bodyProblem(measure: BodyMeasure, stored: number): string | null {
  const [low, high] = measure === 'weight' ? [20, 400] : measure === 'fat' ? [2, 75] : [10, 250];
  return stored >= low && stored <= high ? null : `Check the number for ${BODY_MEASURES[measure].toLowerCase()}.`;
}

/** The average of the last seven days at each point. Points are in order of day. */
export function sevenDayAverage(points: { day: string; value: number }[]): number[] {
  return points.map(({ day }) => {
    const until = Date.parse(day);
    const near = points.filter((p) => Date.parse(p.day) <= until && Date.parse(p.day) > until - 7 * 86_400_000);
    return near.reduce((sum, p) => sum + p.value, 0) / near.length;
  });
}
