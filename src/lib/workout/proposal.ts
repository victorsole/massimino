/** A workout as Massichat proposes it. The numbers come from an AI model, so nothing is certain. */
export interface ProposedWorkout {
  title?: unknown;
  description?: unknown;
  items?: unknown;
}

export interface ProposedExercise {
  name: string;
  sets: number;
  /** "8", "8-12" or "30 sec" */
  reps: string;
  rest: number | null;
  notes: string | null;
}

const text = (value: unknown, longest: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, longest).trim();

/** The number in what was sent, inside the limits; null when there is none. */
function number(value: unknown, lowest: number, highest: number): number | null {
  const n = Math.round(parseFloat(String(value ?? '')));
  return Number.isFinite(n) ? Math.min(highest, Math.max(lowest, n)) : null;
}

/** The proposal as a routine: tidied up, and without rows that name no exercise. */
export function proposedRoutine(workout: ProposedWorkout | null | undefined): { name: string; description: string; exercises: ProposedExercise[] } {
  const items = Array.isArray(workout?.items) ? workout.items : [];
  return {
    name: text(workout?.title, 100) || 'Massichat workout',
    description: text(workout?.description, 500),
    exercises: items.slice(0, 40).flatMap((item: any): ProposedExercise[] => {
      const name = text(item?.exerciseName, 100);
      if (!name) return [];
      return [{
        name,
        sets: number(item.sets, 1, 20) ?? 3,
        reps: text(item.reps, 30) || '10',
        rest: number(item.restSeconds, 0, 900) || null,
        notes: text(item.notes, 200) || null,
      }];
    }),
  };
}

/** Does this message ask for something to train? Then a workout belongs in the answer. In the languages people write to us. */
export const asksForWorkout = (message: string): boolean =>
  /\b(work ?outs?|routines?|circuits?|sessions?|program(me)?s?|exercises?|training|rutinas?|entrenos?|entrenamientos?|ejercicios?|entrenaments?|exercicis?|allenament[oi]|eserciz[io]|sch(eda|ede|ema'?s?)|s[ée]ances?|entra[iî]nements?|exercices?|oefening(en)?|trainingen)\b/i.test(message);
