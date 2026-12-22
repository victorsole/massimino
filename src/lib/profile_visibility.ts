/**
 * Who can see a profile.
 *
 * The setting lives in two places: users.profileVisibility (read by Discover and public
 * profiles) and safety_settings.profileVisibility (written by the Settings page). Until
 * 2026-12-22 the Settings page only wrote the second one, so "Private" had no effect.
 * PUT /api/settings now writes both; readers take the stricter, which also covers
 * accounts that chose "Private" before the fix.
 */

const STRICTNESS = ['PUBLIC', 'TRAINERS_ONLY', 'CONNECTIONS_ONLY', 'PRIVATE'];

export function effectiveVisibility(user: {
  profileVisibility: string;
  safety_settings?: { profileVisibility: string } | null;
}): string {
  const values = [user.profileVisibility, user.safety_settings?.profileVisibility ?? 'PUBLIC'];
  // An unknown value counts as private: never expose someone because of a typo
  const rank = (v: string) => (STRICTNESS.includes(v) ? STRICTNESS.indexOf(v) : STRICTNESS.length - 1);
  return STRICTNESS[Math.max(...values.map(rank))]!;
}
