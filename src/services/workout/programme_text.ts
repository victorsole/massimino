import byeStressBye from '@/templates/bye_stress_bye.json'
import colorado from '@/templates/colorado_experiment.json'
import castellers from '@/templates/castellers.json'
import medical from '@/templates/medical_conditions.json'
import ronnie from '@/templates/ronnie_coleman_volume.json'

/**
 * Programmes whose sessions are read from src/templates, not from the database.
 *
 * The health programmes were imported by guessing: an exercise that was not in the library
 * became whichever one shared its first word, so "Lat Pulldown" turned into a split squat.
 * Their written text is the only safe source. Several other programmes were imported the same
 * way: they keep their stored weeks and days, with the written exercises in them.
 * Two more were saved without their sessions.
 */
type Row = { id: string; name: string; duration: string; programType?: string | null; templateData?: unknown; program_phases?: unknown[] }

const FILES: Record<string, object> = {
  castellers,
  'bye-stress-bye': byeStressBye,
  'ronnie-coleman-mass-builder': ronnie,
  'colorado-experiment-hit': colorado,
}

/** The written exercises for one stored day, or undefined to keep what is stored. */
const WRITTEN: Record<string, (data: any, week: number, day: number, title: string) => any[] | undefined> = {
  // The second half is another split: the day's name says which one ("Day 1, 3 & 5 - Chest, Back & Legs")
  'arnold-volume-workout': (data, _week, _day, title) =>
    data?.variations
      ?.flatMap((variation: any) => variation.workouts)
      .find((w: any) => w.workout_name === title)
      ?.muscle_groups?.flatMap((group: any) => group.exercises),
  // "Use prescribed sets/reps" in all its phases
  'arnold-golden-six': (data) => data?.the_six_exercises,
  'ronnie-coleman-mass-builder': (data, _week, day) => data?.training_days?.find((d: any) => d.day === day)?.exercises,
  'colorado-experiment-hit': (data, week) =>
    data?.workout_phases?.find((phase: any) => {
      const [from, to] = String(phase.weeks).split('-').map(Number)
      return from! <= week && week <= (to ?? from!)
    })?.workout?.exercises,
}

function withWrittenExercises(phases: any[], data: any, written: (typeof WRITTEN)[string]): any[] {
  return phases.map((phase) => ({
    ...phase,
    ...(phase.microcycles && {
      microcycles: phase.microcycles.map((week: any) => ({
        ...week,
        workouts: week.workouts?.map((workout: any) => {
          const exercises = written(data, week.weekNumber, workout.dayNumber, workout.dayLabel)
          if (!exercises?.length) return workout
          return {
            ...workout,
            workout_exercises: exercises.map((e: any) => ({
              exerciseName: e.exercise_name,
              sets: e.sets,
              repsMin: dose(e),
              repsMax: dose(e),
              rest: e.rest_seconds,
              tempo: e.tempo,
              notes: e.notes || e.instructions || e.form_cues?.join('. '),
            })),
          }
        }),
      })),
    }),
  }))
}

const dose = (e: any): string | undefined =>
  e.reps != null ? String(e.reps)
  : e.duration_seconds ? `${e.duration_seconds} sec`
  : e.duration_minutes ? `${e.duration_minutes} min`
  : undefined

/** Programmes that change by phase of recovery: which weeks each written session is for. */
const PHASES: Record<string, { weeks: number; sessions: { workout: number; from: number; to: number; times: number }[] }> = {
  // "Phase 1 (Weeks 1-4)", "Phase 2 (Weeks 5-8)", "Phase 3 (Weeks 9-16)", then normal training; 3 days a week
  postpartum_training: {
    weeks: 24,
    sessions: [
      { workout: 0, from: 1, to: 4, times: 3 },
      { workout: 1, from: 5, to: 8, times: 3 },
      { workout: 2, from: 9, to: 16, times: 3 },
      { workout: 3, from: 17, to: 24, times: 3 },
    ],
  },
  // "Days 3-5", "Days 6-9", "Days 10-14" after surgery
  post_wisdom_tooth_training: {
    weeks: 2,
    sessions: [
      { workout: 0, from: 1, to: 1, times: 1 },
      { workout: 1, from: 1, to: 1, times: 1 },
      { workout: 2, from: 2, to: 2, times: 2 },
    ],
  },
}

function healthProgramme(p: any, duration: string) {
  const phases = PHASES[p.id]
  const toDay = (w: any) => ({
    day_name: w.day,
    focus: w.focus,
    exercises: w.exercises.map((e: any) => ({
      ...e,
      sets: e.sets ?? 1,
      reps: dose(e),
      notes: [e.intensity, e.notes].filter(Boolean).join('. '),
    })),
  })
  const days = phases
    ? phases.sessions.flatMap((s) => Array.from({ length: s.times }, () => ({ ...toDay(p.workouts[s.workout]), weeks: [s.from, s.to] })))
    : p.workouts.map(toDay)
  return {
    duration_weeks: phases?.weeks ?? parseInt(duration, 10),
    frequency_per_week: phases?.sessions[0]?.times ?? days.length,
    training_days: days,
    safety_guidelines: p.safety_guidelines,
    key_modifications: p.key_modifications,
    exercises_to_avoid: p.exercises_to_avoid,
  }
}

/** The programme with the text it was written with. Any other programme comes back as it is. */
export function withProgrammeText<T extends Row>(programme: T): T {
  const templateFile = FILES[programme.id]
  const data: any = templateFile ?? programme.templateData
  const written = WRITTEN[programme.id]
  if (templateFile || written) {
    return {
      ...programme,
      templateData: data,
      ...(written && programme.program_phases && { program_phases: withWrittenExercises(programme.program_phases, data, written) }),
    }
  }
  // Twelve written workouts, stored as one week of the same exercise twenty times
  if (data?.workouts?.[0]?.workout_structure && programme.program_phases) return { ...programme, program_phases: [] }
  if (programme.programType !== 'MEDICAL_CONDITION') return programme
  const health = medical.medical_condition_workouts.find((p: any) => p.name === programme.name && p.workouts)
  if (!health) return programme
  const templateData = healthProgramme(health, programme.duration)
  return {
    ...programme,
    templateData,
    duration: `${templateData.duration_weeks} weeks`,
    // The imported weeks hold the wrong exercises
    ...(programme.program_phases && { program_phases: [] }),
  }
}

/** For lists: with their text, and the same health programme only once (it was imported twice). */
export function withProgrammeTexts<T extends Row>(programmes: T[]): T[] {
  const seen = new Set<string>()
  return programmes.map(withProgrammeText).filter((p) => {
    if (p.programType !== 'MEDICAL_CONDITION') return true
    if (seen.has(p.name)) return false
    seen.add(p.name)
    return true
  })
}
