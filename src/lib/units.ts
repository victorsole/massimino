/**
 * Weight units, in one place.
 *
 * Training volume is stored in kilograms (calculateTrainingVolume converts LB entries on
 * save). The weight of a set is stored as typed, with its own unit (KG or LB) next to it.
 */

export const KG_PER_LB = 0.45359237;

export type WeightPreference = 'kg' | 'lbs';

/** The unit the user picked in Settings > Preferences (kept in localStorage). */
export function getWeightPreference(): WeightPreference {
  if (typeof window === 'undefined') return 'kg';
  return localStorage.getItem('pref_weightUnit') === 'lbs' ? 'lbs' : 'kg';
}

export function setWeightPreference(preference: WeightPreference): void {
  localStorage.setItem('pref_weightUnit', preference);
}

/** The unit as a set stores it. */
export const storedUnit = (preference: WeightPreference): 'KG' | 'LB' => (preference === 'lbs' ? 'LB' : 'KG');

export const toKg = (value: number, unit: string): number => (unit === 'LB' ? value * KG_PER_LB : value);

export const fromKg = (kg: number, preference: WeightPreference): number => (preference === 'lbs' ? kg / KG_PER_LB : kg);

/** Convert a stored volume (always kg) to the preferred unit. */
export function volumeForDisplay(volumeKg: number, preference: WeightPreference): number {
  return Math.round(fromKg(volumeKg, preference));
}

/** Convert the weight of one set to the preferred unit, to one decimal. */
export function weightForDisplay(value: number, unit: string, preference: WeightPreference): number {
  return Math.round(fromKg(toKg(value, unit), preference) * 10) / 10;
}
