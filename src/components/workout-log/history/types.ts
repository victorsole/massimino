/** A workout in the history, as the sessions list sends it. */
export interface PastWorkout {
  id: string;
  title: string | null;
  date: string;
  startTime: string;
  duration: number | null;
  isComplete: boolean;
  totalSets: number;
  totalVolume: number | null;
  experiencePoints: number;
  effortLevel: number | null;
  sessionNotes: string | null;
  coachId: string | null;
  coach: { id: string; name: string | null } | null;
}

/** The day of a workout is a plain date: it must not move with the time zone. */
export const longDay = (date: string): string =>
  new Date(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** 3725 seconds → "1 h 2 min". Null for a workout that was left open for days. */
export function howLong(seconds: number | null): string | null {
  if (!seconds || seconds > 12 * 3600) return null;
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
