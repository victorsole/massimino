import { lastWeek, storedWeek, templateSessionsForWeek, trainingDays } from '@/lib/programme_sessions';

/** One exercise as the programme writes it. */
export interface PlannedExercise {
  name: string;
  /** Its id in the library, when the programme already knows it. */
  exerciseId: string | null;
  sets: string | number | null;
  /** "8-12", "30 sec", 10 */
  dose: string;
  rest: string | number | null;
  notes: string | null;
  section: string | null;
  /** How fast, as written: "4-1-2", "Slow". */
  tempo: string | null;
  /** The same letter for exercises done back to back. */
  superset: string | null;
}

export interface ProgrammeDay {
  week: number;
  day: number;
  title: string;
  subtitle: string;
  exercises: PlannedExercise[];
  /** A rest day has no exercises; `nextDay` is where the next workout is, when there is one this week. */
  restDay: boolean;
  nextDay: { day: number; title: string } | null;
}

const doseOf = (min: unknown, max: unknown): string => {
  const [a, b] = [min, max].map((v) => String(v ?? '').trim());
  if (!a || !b || a === b) return a || b;
  return `${a}-${b}`;
};

/** 300 → "5 min", "30-60" → "30-60 sec", "Max (aim 30-60)" → "Max (aim 30-60 sec)" */
const seconds = (written: unknown): string => {
  const n = Number(written);
  if (n >= 120 && n % 60 === 0) return `${n / 60} min`;
  return n ? `${n} sec` : String(written).replace(/(\d+(?:\s*[-–]\s*\d+)?)(?!.*\d)/, '$1 sec');
};

/** "Tandem stance hold (3x20 sec)", "Jump Squats – 3x10": some programmes write it all in the name. */
const inName = (name: string): { sets: string; dose: string } | null => {
  const found = name.match(/\b(\d{1,2})\s*x\s*(\d+(?:\s*[-–]\s*\d+)?(?:\s*(?:s|secs?|mins?|m|reps?)\b)?)(\s*\/\s*(?:side|leg)|\s+(?:each|per) (?:side|leg))?/i);
  return found && { sets: found[1]!, dose: `${found[2]!.trim()}${found[3] ? ' per side' : ''}` };
};

/** "20 min alternating jog and walk", "Hip flexor stretch (30 sec each)". A rest is not the exercise. */
const timeInName = (name: string): string => {
  const found = name.match(/(\d+(?:\s*[-–]\s*\d+)?)\s*(s|secs?|seconds|mins?|minutes)\b(?!\s*rest)/i);
  return found ? `${found[1]} ${/^s/i.test(found[2]!) ? 'sec' : 'min'}` : '';
};

const TOGETHER = /^(?:tri-?set|super-?set|giant set)\s*:\s*/i;

/**
 * Letters for what is done back to back: A, B, C in the order of the workout. Some programmes
 * say it in the name: "TRI-SET: Hammer Curls" goes with its neighbours that say the same.
 */
function grouped(exercises: PlannedExercise[]): PlannedExercise[] {
  const letters = new Map<string, string>();
  let run = 0;
  return exercises.map((e, i) => {
    const said = TOGETHER.test(e.name);
    if (said && !TOGETHER.test(exercises[i - 1]?.name ?? '')) run += 1;
    const group = said ? `name ${run}` : e.superset;
    if (!group) return e;
    if (!letters.has(group)) letters.set(group, String.fromCharCode(65 + letters.size));
    return { ...e, name: e.name.replace(TOGETHER, ''), superset: letters.get(group)! };
  });
}

const planned = (ex: any, section?: string | null): PlannedExercise => {
  const written = String(ex.exercise_name || ex.exercise || ex.name || ex.exerciseName || '');
  const text = inName(written);
  const dose = doseOf(ex.reps_min || ex.repsMin || ex.reps, ex.reps_max || ex.repsMax || ex.reps)
    || (ex.duration_seconds || ex.work_seconds ? seconds(ex.duration_seconds || ex.work_seconds) : '')
    || (ex.duration_minutes ? `${ex.duration_minutes} min` : '')
    || (ex.distance_meters ? `${ex.distance_meters} m` : '')
    || (text?.dose ?? timeInName(written));
  const tempo = String(ex.tempo ?? '').trim();
  return {
    // "Jump Squats – 3x10" is the exercise Jump Squats
    name: text ? written.replace(/\s*[–-]\s*\d{1,2}\s*x\s*\d+.*$/i, '').trim() : written,
    exerciseId: null,
    sets: ex.sets ?? text?.sets ?? null,
    dose: ex.per_side && dose && !/side/i.test(dose) ? `${dose} per side` : dose,
    // "8 x 30s sprint / 90s rest"
    rest: ex.rest_seconds ?? ex.rest ?? (text && written.match(/(\d+\s*(?:s|sec|min))\w*\s+rest\b/i)?.[1]) ?? null,
    notes: [ex.notes, ex.load_guidance].filter(Boolean).join(' ') || null,
    section: section ?? ex.section ?? null,
    tempo: /[a-z\d]/i.test(tempo) && tempo !== dose ? tempo : null,
    superset: ex.superset ?? null,
  };
};

const fromSections = (sections: any): PlannedExercise[] =>
  (Array.isArray(sections) ? sections : []).flatMap((s: any) =>
    (Array.isArray(s.exercises) ? s.exercises : []).map((ex: any) => planned(ex, s.section_name || s.name))
  );

/** The exercises as written in templateData, which has the right names when both exist. */
function writtenExercises(data: any, day: number): PlannedExercise[] {
  if (!data) return [];
  const key = Object.keys(data).find((k) => Number(k.match(/^day_(\d+)_/)?.[1]) === day);
  if (key) return fromSections(data[key]?.sections);
  const session = (data.workout_sessions ?? []).find?.((s: any) => s.day === day || s.day_number === day);
  if (session) return fromSections(session.sections);
  const scheduled = (data.weekly_schedule ?? []).find?.((d: any) => d.day === day);
  return scheduled?.workout_key ? fromSections(data[scheduled.workout_key]?.sections) : [];
}

/** What a programme asks for on a day. Null when it has no sessions written at all. */
export function programmeDay(programme: any, week: number, day: number): ProgrammeDay | null {
  const base = { week, day, exercises: [] as PlannedExercise[], restDay: false, nextDay: null };
  const stored = storedWeek(programme, week);

  if (!stored) {
    const sessions = templateSessionsForWeek(programme.templateData, week);
    if (sessions.length === 0) return null;
    const today = sessions[day - 1];
    // Past the last session of this week
    if (!today) return { ...base, title: 'Rest day', subtitle: '', restDay: true };
    return {
      ...base,
      title: today.day_name || `Day ${day}`,
      subtitle: today.focus ?? '',
      exercises: grouped((today.exercises ?? []).map((ex: any) => planned(ex)).filter((ex) => ex.name)),
    };
  }

  const workouts = [...stored.microcycle.workouts].sort((a: any, b: any) => a.dayNumber - b.dayNumber);
  const title = (w: any) => w.dayLabel || w.name || `Day ${w.dayNumber}`;
  const today = workouts.find((w: any) => w.dayNumber === day);
  if (!today) {
    const next = workouts.find((w: any) => w.dayNumber > day) ?? workouts[0];
    return { ...base, title: 'Rest day', subtitle: '', restDay: true, nextDay: { day: next.dayNumber, title: title(next) } };
  }
  // The written sessions count when they are the same days; else "Push Day" would get another day's exercises
  const sameDays = workouts.every((w: any) => writtenExercises(programme.templateData, w.dayNumber).length > 0);
  const written = sameDays ? writtenExercises(programme.templateData, day) : [];
  return {
    ...base,
    title: title(today),
    subtitle: [stored.phase?.title, stored.phase?.description, today.focus].filter(Boolean).join(' • '),
    exercises: grouped(written.length
      ? written
      : (today.workout_exercises ?? []).map((ex: any) => {
          // Some stored weeks carry the written exercises (see programme_text.ts): those have only a name
          const fromText = planned(ex);
          return {
            ...fromText,
            name: ex.exercises?.name ?? ex.exercise_slots?.slotLabel ?? (fromText.name || 'Exercise'),
            exerciseId: ex.exercises?.id ?? null,
          };
        })),
  };
}

export interface WeekGroup {
  /** "Week 1", "Weeks 1 to 4", "Weeks 1, 3 and 5", "Every week". */
  label: string;
  /** What every day of these weeks says under its title: said once, above them. */
  note: string;
  days: ProgrammeDay[];
}

/** Takes the words that all days share out of the days. */
function sharedNote(days: ProgrammeDay[]): Pick<WeekGroup, 'note' | 'days'> {
  const parts = days.map((d) => d.subtitle.split(' • ').filter(Boolean));
  const shared = days.length > 1 ? parts[0]!.filter((part) => parts.every((other) => other.includes(part))) : [];
  return {
    note: shared.join(' • '),
    days: days.map((d, i) => ({ ...d, subtitle: parts[i]!.filter((part) => !shared.includes(part)).join(' • ') })),
  };
}

/** 1, 2, 3, 5 → "1 to 3 and 5" */
function ranges(numbers: number[]): string {
  const runs: [number, number][] = [];
  for (const n of numbers) {
    const last = runs[runs.length - 1];
    if (last && last[1] === n - 1) last[1] = n;
    else runs.push([n, n]);
  }
  const parts = runs.flatMap(([from, to]) => (to === from + 1 ? [`${from}`, `${to}`] : [from === to ? `${from}` : `${from} to ${to}`]));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]!;
}

/** The whole programme, week by week. Weeks that ask for the same are joined. */
export function programmeWeeks(programme: any): WeekGroup[] {
  const last = lastWeek(programme);
  const endless = !Number.isFinite(last);
  const groups = new Map<string, { weeks: number[]; days: ProgrammeDay[] }>();
  for (let week = 1; week <= (endless ? 1 : Math.min(last, 104)); week++) {
    const days = trainingDays(programme, week).map((day) => programmeDay(programme, week, day)!).filter((d) => d && !d.restDay);
    if (days.length === 0) continue;
    const same = JSON.stringify(days.map((d) => ({ ...d, week: 0 })));
    const group = groups.get(same);
    if (group) group.weeks.push(week);
    else groups.set(same, { weeks: [week], days });
  }
  const all = [...groups.values()];
  return all.map(({ weeks, days }) => ({
    label: endless ? (/cycle/i.test(programme.duration ?? '') ? 'Every cycle' : 'Every week')
      : all.length === 1 && weeks.length > 1 ? 'Every week'
      : `${weeks.length > 1 ? 'Weeks' : 'Week'} ${ranges(weeks)}`,
    ...sharedNote(days),
  }));
}
