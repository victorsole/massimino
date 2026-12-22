/**
 * Reads the sessions of a programme, whichever way its template stores them:
 *  - program_phases > microcycles > workouts (database). Some store one week that repeats;
 *  - templateData.training_days: a flat list, usually named "Week 1 - Session 2: ...";
 *  - templateData.weekly_structure: weeks with sessions, or with workout_a / workout_b;
 *  - templateData.workouts: workouts by phase, each phase repeated for its share of the weeks;
 *  - templateData.main_workout: a single session, repeated;
 *  - templateData.training_split: a session name per weekday, repeated.
 */
type Programme = { templateData?: any; duration?: string | null; program_phases?: any[] | null };
type TemplateSession = { day_name: string; focus?: string; exercises: any[] };

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

// In training order: the database does not keep the order of the keys
const WORKOUT_PARTS = ['warm_up', 'activation', 'skill_development', 'resistance_training', 'athletes_choice', 'cool_down'];
const PART_NAMES: Record<string, string> = {
  warm_up: 'Warm-up', activation: 'Activation', skill_development: 'Skill development', resistance_training: 'Resistance training',
  athletes_choice: 'Your choice', main_workout: 'Main workout', cool_down: 'Cool-down',
};
/**
 * The exercises of these parts of a workout, each knowing which part it is from. The ones done
 * back to back ("supersets", or a circuit written as one exercise) share the same `superset`.
 */
const inParts = (workout: any, parts: string[]): any[] =>
  parts.flatMap((part) => {
    const section = PART_NAMES[part];
    const alone = (workout[part]?.exercises ?? []).flatMap((e: any, i: number) =>
      Array.isArray(e.circuit)
        ? e.circuit.map((c: any) => ({ sets: e.sets, rest_seconds: e.rest_seconds, notes: e.notes, ...c, superset: `${part} circuit ${i}` }))
        : [e]
    );
    const together = (workout[part]?.supersets ?? []).flatMap((s: any, i: number) =>
      (s.exercises ?? []).map((e: any) => ({ ...e, superset: `${part} ${i}` }))
    );
    return [...alone, ...together].map((e) => ({ ...e, section }));
  });

/** A session written as lines. "3 rounds:" opens a circuit, and "30s rest" closes it. */
function fromLines(lines: string[]): any[] {
  const exercises: any[] = [];
  let rounds: { sets: string; superset: string } | null = null;
  lines.forEach((line, i) => {
    const opens = line.match(/^(\d+) rounds?\s*:\s*$/i);
    const rest = line.match(/^(\d+)\s*(s|sec|min)\w*\s+rest$/i);
    if (opens) rounds = { sets: opens[1]!, superset: `rounds ${i}` };
    else if (rest) {
      const last = exercises[exercises.length - 1];
      if (last) last.rest_seconds = Number(rest[1]) * (/^m/i.test(rest[2]!) ? 60 : 1);
      rounds = null;
    } else exercises.push({ exercise_name: line, ...rounds });
  });
  return exercises;
}

const storedWeeks = (programme: Programme): { phase: any; microcycle: any }[] =>
  (programme.program_phases ?? [])
    .flatMap((phase: any) => (phase.microcycles ?? []).map((microcycle: any) => ({ phase, microcycle })))
    .filter(({ microcycle }) => microcycle.workouts?.length > 0);

/** The phase and week from the database, or null. A programme with one stored week repeats it. */
export function storedWeek(programme: Programme, week: number): { phase: any; microcycle: any } | null {
  const weeks = storedWeeks(programme);
  return weeks.find((w) => w.microcycle.weekNumber === week) ?? (weeks.length === 1 ? weeks[0]! : null);
}

/** The sessions of one week from templateData, in order. */
export function templateSessionsForWeek(data: any, week: number): TemplateSession[] {
  const days: any[] = Array.isArray(data?.training_days) ? data.training_days : [];
  if (days.length > 0) {
    if (days.every((day) => Array.isArray(day.weeks))) {
      return days.filter((day) => day.weeks[0] <= week && week <= day.weeks[1]);
    }
    // "Week 1 - Session 2: ...", "Week 1 - Workout B", "Week 5-8 Overview" (the same for all four)
    const parsed = days.map((day) => {
      const m = String(day.day_name || '').match(/Week\s+(\d+)\s*-\s*(?:(\d+)|[a-z])/i);
      return m ? { from: Number(m[1]), to: Number(m[2] ?? m[1]), day } : null;
    });
    if (parsed.every(Boolean)) {
      return parsed.filter((x) => x!.from <= week && week <= x!.to).map((x) => x!.day);
    }
    // No week in the names: go through the list in order
    const weeks = Number(data.duration_weeks) || 1;
    const perWeek = Number(data.frequency_per_week) || Math.ceil(days.length / weeks);
    const start = (week - 1) * perWeek;
    const inWeek = days.slice(start, start + perWeek);
    // Fewer sessions than weeks: start again from the first one
    return days.length >= weeks * perWeek
      ? inWeek
      : Array.from({ length: perWeek }, (_, i) => days[(start + i) % days.length]);
  }

  if (data?.workouts?.[0]?.workout_structure) {
    // "Complete workouts 1-4 before 5-8, then 9-12", three times a week, up to twelve weeks
    const phases = [...new Set<number>(data.workouts.map((w: any) => w.phase))];
    const weeksEach = Math.max(1, Math.floor(12 / phases.length));
    const index = Math.floor((week - 1) / weeksEach);
    const inPhase = data.workouts.filter((w: any) => w.phase === phases[index]);
    if (inPhase.length === 0) return [];
    const start = ((week - 1) % weeksEach) * 3;
    return [0, 1, 2].map((i) => {
      const workout = inPhase[(start + i) % inPhase.length];
      return {
        day_name: `Workout ${workout.workout_number}`,
        focus: workout.phase_name,
        exercises: inParts(workout.workout_structure, WORKOUT_PARTS).map((e: any) =>
          // A stretch is written as 1 repetition with "30 sec" as its tempo
          e.reps === 1 && /\d+\s*(sec|min)/i.test(e.tempo ?? '') ? { ...e, reps: e.tempo, tempo: null } : e
        ),
      };
    });
  }

  const entry = Array.isArray(data?.weekly_structure)
    ? data.weekly_structure.find((w: any) => w.week === week)
    : null;
  if (Array.isArray(entry?.sessions)) {
    return entry.sessions.map((s: any) => ({
      day_name: s.name,
      focus: s.goal || entry.theme,
      exercises: fromLines(s.components ?? s.details ?? []),
    }));
  }
  if (entry?.workout_a || entry?.workout_b) {
    return WEEKDAYS.map((d) => String(data.weekly_schedule?.[d] ?? '')).flatMap((name) => {
      const letter = name.match(/^Workout ([AB])\b/)?.[1];
      const work = letter && entry[`workout_${letter.toLowerCase()}`];
      return work ? [{ day_name: name, focus: entry.theme, exercises: [{ exercise_name: work }] }] : [];
    });
  }

  if (data?.main_workout?.exercises?.length) {
    return [{
      day_name: data.name,
      focus: data.training_type,
      exercises: inParts(data, ['warm_up', 'main_workout', 'cool_down']),
    }];
  }

  if (data?.training_split) {
    return WEEKDAYS.map((d) => String(data.training_split[d] ?? ''))
      .filter((name) => name && !/\brest\b|optional/i.test(name))
      .map((name) => ({ day_name: name, exercises: [] }));
  }
  return [];
}

/** The last week of the programme; Infinity when it is a cycle without an end. */
export function lastWeek(programme: Programme): number {
  const stored = storedWeeks(programme).map((w) => w.microcycle.weekNumber);
  if (stored.length > 1) return Math.max(...stored);
  const data = programme.templateData;
  const inData = Number(data?.duration_weeks ?? data?.metadata?.duration_weeks);
  if (inData > 0) return inData;
  // "12 weeks", or the longest of "4-12 weeks"
  const inText = programme.duration?.match(/(\d+)\s*weeks?\b/i);
  return inText ? Number(inText[1]) : Infinity;
}

const sessionsInWeek = (programme: Programme, week: number): number =>
  storedWeek(programme, week)?.microcycle.workouts.length ?? templateSessionsForWeek(programme.templateData, week).length;

/** The days of a week that have a session: 1, 2, 3, 5, 6, 7 when the fourth is for rest. */
export function trainingDays(programme: Programme, week: number): number[] {
  const stored = storedWeek(programme, week);
  if (stored) return stored.microcycle.workouts.map((w: any) => w.dayNumber).sort((a: number, b: number) => a - b);
  return templateSessionsForWeek(programme.templateData, week).map((_, i) => i + 1);
}

/** Workouts from the first week to the last; 0 when the programme has no end or no sessions. */
export function totalWorkouts(programme: Programme): number {
  const weeks = lastWeek(programme);
  if (!Number.isFinite(weeks)) return 0;
  let total = 0;
  for (let week = 1; week <= weeks; week++) total += sessionsInWeek(programme, week);
  return total;
}

/** Where the programme goes after finishing a day, or null when that was the last one. */
export function nextPosition(programme: Programme, week: number, day: number): { week: number; day: number } | null {
  const stored = storedWeek(programme, week);
  // Day numbers skip rest days (1, 2, 3, 5, 6, 7): the week ends at the highest one
  const lastDay = stored
    ? Math.max(...stored.microcycle.workouts.map((w: any) => w.dayNumber))
    : templateSessionsForWeek(programme.templateData, week).length || 7;
  if (day < lastDay) return { week, day: day + 1 };
  // Weeks without sessions are skipped, so nobody gets stuck in one
  const last = Math.min(lastWeek(programme), week + 52);
  for (let next = week + 1; next <= last; next++) {
    if (sessionsInWeek(programme, next) > 0) return { week: next, day: 1 };
  }
  return null;
}
