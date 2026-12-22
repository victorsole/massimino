import { describe, expect, it } from 'vitest';
import { programmeFacts } from './programme_facts';
import { programmeWeeks } from './programme_today';

describe('what a programme says about itself', () => {
  it('fills in nothing that is not written', () => {
    expect(programmeFacts(null)).toEqual({ minutes: null, places: [], equipment: [], extras: [], goals: [], notGoals: [], safety: [] });
  });
  it('reads minutes however they are written', () => {
    const minutes = (data: object) => programmeFacts(data).minutes;
    expect(minutes({ metadata: { session_duration_minutes: { min: 30, max: 45 } } })).toBe('30-45 min');
    expect(minutes({ session_duration: { max_minutes: 60, min_minutes: 30 } })).toBe('30-60 min');
    expect(minutes({ duration_minutes: 60 })).toBe('60 min');
    expect(minutes({ program: { time_per_workout: '60-75 Minutes' } })).toBe('60-75 min');
  });
  it('tells what is needed from what is useful', () => {
    expect(programmeFacts({ equipment: ['Plyo box', 'Optional balance pad'] })).toMatchObject({ equipment: ['Plyo box'], extras: ['balance pad'].map(() => 'Balance pad') });
    expect(programmeFacts({ equipment: { required: ['jump_rope'], optional: ['Chalk'] } })).toMatchObject({ equipment: ['Jump rope'], extras: ['Chalk'] });
  });
  it('puts the main goal first and keeps apart what it will not do', () => {
    const facts = programmeFacts({ goals: { progress_goals: ['b'], what_program_cannot_do: ['c'], outcome_goal: 'a' } });
    expect(facts).toMatchObject({ goals: ['a', 'b'], notGoals: ['c'] });
  });
  it('shows every warning, under the right name', () => {
    const facts = programmeFacts({ red_flags_stop: ['Chest pain'], prerequisites: { do_not_start_if: ['Injury'], consult_doctor_if: ['Over 40'] }, exercises_to_avoid: ['Deep squats'], safety_guidelines: ['Breathe'] });
    expect(facts.safety.map((s) => [s.title, s.tone, s.items[0]])).toEqual([
      ['Stop at once if you feel', 'stop', 'Chest pain'], ['Do not start if', 'stop', 'Injury'], ['Safety guidelines', 'care', 'Breathe'],
      ['Ask your doctor first if', 'care', 'Over 40'], ['Exercises to avoid', 'care', 'Deep squats'],
    ]);
  });
});

describe('the weeks of a programme', () => {
  const labels = (programme: object) => programmeWeeks(programme).map((w) => [w.label, w.days.length]);
  it('joins the weeks that ask for the same', () => {
    const day = (name: string, weeks: number[]) => ({ day_name: name, exercises: [{ name: 'Squat', sets: 3, reps: 5 }], weeks });
    expect(labels({ templateData: { duration_weeks: 5, training_days: [day('A', [1, 4]), day('B', [1, 4]), day('C', [5, 5])] } })).toEqual([['Weeks 1 to 4', 2], ['Week 5', 1]]);
    expect(labels({ duration: '8 weeks', templateData: { main_workout: { exercises: [{ name: 'Squat' }] } } })).toEqual([['Every week', 1]]);
  });
  it('names weeks that alternate, and cycles', () => {
    const week = (weekNumber: number, name: string) => ({ weekNumber, workouts: [{ dayNumber: 2, dayLabel: name, workout_exercises: [] }] });
    expect(labels({ program_phases: [{ microcycles: [week(1, 'A'), week(2, 'B'), week(3, 'A'), week(4, 'B'), week(5, 'A')] }] })).toEqual([['Weeks 1, 3 and 5', 1], ['Weeks 2 and 4', 1]]);
    expect(labels({ duration: '8 days per cycle', program_phases: [{ microcycles: [week(1, 'A')] }] })).toEqual([['Every cycle', 1]]);
  });
  it('says once, above the days, what every day says', () => {
    const days = (...focus: string[]) => focus.map((f, i) => ({ dayNumber: i + 1, dayLabel: `Day ${i + 1}`, focus: f, workout_exercises: [] }));
    const read = (...focus: string[]) => {
      const [week] = programmeWeeks({ program_phases: [{ description: 'Learn the lifts', microcycles: [{ weekNumber: 1, workouts: days(...focus) }] }] });
      return [week!.note, ...week!.days.map((d) => d.subtitle)];
    };
    expect(read('Legs', 'Back')).toEqual(['Learn the lifts', 'Legs', 'Back']);
    expect(read('Legs')).toEqual(['', 'Learn the lifts • Legs']);
  });
});
