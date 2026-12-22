/**
 * What a programme says about itself: minutes, places, equipment, goals and safety. Each
 * programme writes these under its own names, so this is the one place that knows them all.
 * What is not written stays empty: nothing here is filled in with a guess.
 */
export interface SafetyList {
  title: string;
  items: string[];
  /** 'stop' is shown in red, 'care' in amber. */
  tone: 'stop' | 'care';
}

export interface ProgrammeFacts {
  minutes: string | null;
  places: string[];
  equipment: string[];
  /** Useful, not needed. */
  extras: string[];
  goals: string[];
  notGoals: string[];
  safety: SafetyList[];
}

/** Every text inside a value, however deep. */
const texts = (value: any): string[] => {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) return value.flatMap(texts);
  return value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
};

/** "jump_rope" → "Jump rope" */
const inWords = (text: string): string =>
  /^[a-z0-9]+(_[a-z0-9]+)*$/.test(text) ? (text.charAt(0).toUpperCase() + text.slice(1)).replace(/_/g, ' ') : text;

function minutesOf(data: any, meta: any): string | null {
  const written =
    meta.session_duration_minutes ?? data.session_duration_minutes ?? data.session_duration ?? data.duration_minutes ??
    data.program?.time_per_workout ?? data.schedule?.workout_duration_minutes;
  if (!written) return null;
  const numbers = typeof written === 'object'
    ? [written.min ?? written.min_minutes, written.max ?? written.max_minutes]
    : String(written).match(/\d+/g) ?? [];
  const known = [...new Set(numbers.filter(Boolean).map(Number))];
  return known.length ? `${known.slice(0, 2).join('-')} min` : null;
}

export function programmeFacts(data: any): ProgrammeFacts {
  const d = data ?? {};
  const meta = d.metadata ?? {};

  const kit = meta.equipment ?? d.equipment ?? d.equipment_needed ?? d.equipment_required;
  const byNeed = kit && typeof kit === 'object' && !Array.isArray(kit);
  const listed = byNeed ? [] : texts(kit);
  const isExtra = (item: string) => /^optional\b/i.test(item);

  const goals = d.goals ?? d.goal;
  const goalKeys = goals && typeof goals === 'object' && !Array.isArray(goals) ? Object.keys(goals) : [];
  const isNot = (key: string) => /cannot/.test(key);
  // The database does not keep the order of the keys, so the main goal is put first by name
  const first = ['primary_goal', 'outcome_goal', 'outcome_goals', 'progress_goal', 'progress_goals'];
  const order = (key: string) => (first.includes(key) ? first.indexOf(key) : first.length);

  const list = (title: string, value: any, tone: SafetyList['tone']): SafetyList[] => {
    const items = texts(value);
    return items.length ? [{ title, items, tone }] : [];
  };
  const before = d.prerequisites ?? {};

  return {
    minutes: minutesOf(d, meta),
    places: texts(meta.settings ?? d.settings),
    equipment: (byNeed ? texts([kit.required, kit.essential, kit.minimal]) : listed.filter((i) => !isExtra(i))).map(inWords),
    extras: (byNeed ? texts([kit.recommended, kit.helpful, kit.ideal, kit.optional]) : listed.filter(isExtra).map((i) => i.replace(/^optional:?\s*/i, '').replace(/^./, (c) => c.toUpperCase()))).map(inWords),
    goals: goalKeys.length
      ? goalKeys.filter((k) => !isNot(k)).sort((a, b) => order(a) - order(b)).flatMap((k) => texts(goals[k]))
      : texts(goals),
    notGoals: goalKeys.filter(isNot).flatMap((k) => texts(goals[k])),
    safety: [
      ...list('Stop at once if you feel', d.red_flags_to_stop ?? d.red_flags_stop, 'stop'),
      ...list('Do not start if', before.do_not_start_if, 'stop'),
      ...list('Safety guidelines', d.safety_guidelines, 'care'),
      ...list('Ask your doctor first if', before.consult_doctor_if, 'care'),
      ...list('Before you start', [before.required, before.recommended], 'care'),
      ...list('Exercises to avoid', d.exercises_to_avoid, 'care'),
      ...list('How to adapt', Array.isArray(d.key_modifications) ? d.key_modifications : null, 'care'),
    ],
  };
}
