/**
 * Weight units, in one place.
 *
 * Training volume is stored in kilograms (calculateTrainingVolume converts LB entries on
 * save). The weight of a set is stored as typed, with its own unit (KG or LB) next to it.
 */

const KG_PER_LB = 0.45359237;

export type WeightPreference = 'kg' | 'lbs';

/** The unit the user picked in Settings > Preferences (kept in localStorage). */
export function getWeightPreference(): WeightPreference {
  if (typeof window === 'undefined') return 'kg';
  return localStorage.getItem('pref_weightUnit') === 'lbs' ? 'lbs' : 'kg';
}

/** Convert a stored volume (always kg) to the preferred unit. */
export function volumeForDisplay(volumeKg: number, preference: WeightPreference): number {
  return Math.round(preference === 'lbs' ? volumeKg / KG_PER_LB : volumeKg);
}

/** Convert the weight of one set to the preferred unit, to one decimal. */
export function weightForDisplay(value: number, storedUnit: string, preference: WeightPreference): number {
  const kg = storedUnit === 'LB' ? value * KG_PER_LB : value;
  const shown = preference === 'lbs' ? kg / KG_PER_LB : kg;
  return Math.round(shown * 10) / 10;
}
