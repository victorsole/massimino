'use client';

import { useCallback, useEffect, useState } from 'react';
import { MyPrograms } from '@/components/programs/my_programs';
import { Button } from '@/components/ui/button';
import { totalWorkouts as programmeWorkouts } from '@/lib/programme_sessions';
import { UserProgram } from '@/types/program';

/** A subscription as the database keeps it, in the form the programme cards read. */
function toUserProgram(sub: any): UserProgram {
  const template = sub.program_templates;
  const templateData = template.templateData || {};

  // Extract duration_weeks from various sources
  const getDurationWeeks = (): number => {
    // 1. From templateData metadata
    if (templateData.metadata?.duration_weeks) return templateData.metadata.duration_weeks;
    // 2. From program_structure
    if (templateData.program_structure?.duration_weeks) return templateData.program_structure.duration_weeks;
    // 3. Parse from template.duration string (e.g., "12 Weeks", "8 weeks")
    if (template.duration) {
      const match = template.duration.match(/(\d+)\s*week/i);
      if (match) return parseInt(match[1]);
    }
    // 4. Count program phases as weeks fallback
    if (template.program_phases?.length) return template.program_phases.length;
    // 5. For programs with day_X structure, estimate weeks from days
    const dayKeys = Object.keys(templateData).filter(k => k.startsWith('day_'));
    if (dayKeys.length > 0 && templateData.program_structure?.cycle_length) {
      // Assume indefinite/ongoing program - show 12 weeks as default
      return 12;
    }
    return 0;
  };

  // Extract frequency (training days per week)
  const getFrequencyPerWeek = (): number => {
    // 1. From templateData metadata
    if (templateData.metadata?.frequency_per_week) return templateData.metadata.frequency_per_week;
    // 2. From program_structure.training_days
    if (templateData.program_structure?.training_days) return templateData.program_structure.training_days;
    // 3. Count non-rest days in weekly_schedule
    if (templateData.weekly_schedule?.length) {
      return templateData.weekly_schedule.filter((d: any) =>
        d.focus?.toLowerCase() !== 'rest' && d.muscle_groups?.length > 0
      ).length;
    }
    // 4. Count day_X keys in templateData
    const dayKeys = Object.keys(templateData).filter(k => k.startsWith('day_'));
    if (dayKeys.length > 0) {
      // Count non-rest days
      let trainingDays = 0;
      for (const key of dayKeys) {
        const day = templateData[key];
        if (day && !key.toLowerCase().includes('rest') && day.sections?.length > 0) {
          trainingDays++;
        }
      }
      return trainingDays || dayKeys.length;
    }
    return 0;
  };

  const durationWeeks = getDurationWeeks();
  const frequencyPerWeek = getFrequencyPerWeek();
  const totalWorkouts = programmeWorkouts(template) || templateData.metadata?.total_workouts || (durationWeeks * frequencyPerWeek) || 0;

  return {
    subscription: {
      id: sub.id,
      user_id: sub.userId,
      program_id: sub.programId,
      started_at: sub.startedAt || sub.createdAt,
      current_week: sub.currentWeek || 1,
      current_day: sub.currentDay || 1,
      progress_percentage: totalWorkouts > 0 ? Math.min(100, Math.round(((sub.workoutsCompleted || 0) / totalWorkouts) * 100)) : 0,
      is_active: sub.isActive,
      status: sub.status,
      is_currently_active: !!sub.isCurrentlyActive,
      completed_workouts: sub.workoutsCompleted || 0,
      total_workouts: totalWorkouts,
    },
    program: {
      metadata: {
        program_name: template.name || templateData.metadata?.program_name || templateData.template_name || 'Unknown Program',
        program_id: template.id || sub.programId,
        author: templateData.metadata?.author || templateData.athlete_info?.name || 'Massimino',
        version: templateData.metadata?.version || '1.0',
        creation_date: template.createdAt,
        last_updated: template.updatedAt,
        description: template.description || templateData.metadata?.description || '',
        goal: templateData.metadata?.goal || template.category || '',
        methodology: templateData.metadata?.methodology || templateData.program_structure?.split_type || '',
        target_audience: templateData.metadata?.target_audience || '',
        level: templateData.metadata?.level || template.difficulty || 'Intermediate',
        settings: templateData.metadata?.settings || [],
        duration_weeks: durationWeeks,
        total_workouts: totalWorkouts,
        frequency_per_week: frequencyPerWeek,
        session_duration_minutes: templateData.metadata?.session_duration_minutes || { min: 45, max: 60 },
        equipment: templateData.metadata?.equipment || { required: [] },
        tags: templateData.metadata?.tags || [],
      },
      program_philosophy: templateData.program_philosophy || {
        origin: templateData.athlete_info?.name ? `${templateData.athlete_info.name}'s training methodology` : '',
        core_principles: templateData.training_principles ? Object.values(templateData.training_principles) : [],
        training_approach: templateData.athlete_info?.training_philosophy || '',
        differentiator: ''
      },
      prerequisites: templateData.prerequisites || { required: [] },
      red_flags_to_stop: templateData.red_flags_to_stop || [],
      goals: templateData.goals || { primary_goal: '', outcome_goals: [], what_program_can_do: [], what_program_cannot_do: [] },
      workout_sessions: templateData.workout_sessions || templateData.weekly_schedule || [],
      progression_strategy: templateData.progression_strategy || { primary_method: '', when_to_progress: '', how_to_progress: [] },
      progress_tracking: templateData.progress_tracking || { tracking_metrics: [], check_in_frequency: '', success_criteria: '' },
      implementation_for_massimino: templateData.implementation_for_massimino || { usage: '', customization_points: [] },
      sport_demands: templateData.sport_demands,
    },
    next_workout: null, // Could be computed from program phases
  };
}

export function MyProgramsTab({ onBrowse }: { onBrowse: () => void }) {
  const [programs, setPrograms] = useState<UserProgram[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const subs = await fetch('/api/workout/programs?subscriptions=true')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    setFailed(!Array.isArray(subs));
    if (Array.isArray(subs)) setPrograms(subs.filter((sub) => sub?.program_templates).map(toUserProgram));
  }, []);
  useEffect(() => void load(), [load]);

  if (failed && !programs) {
    return (
      <div className="rounded-card border bg-card p-6 text-center">
        <p>Your programmes could not be loaded.</p>
        <Button className="mt-3 h-11" onClick={() => void load()}>Try again</Button>
      </div>
    );
  }
  if (!programs) return <div className="h-64 animate-pulse rounded-card bg-muted" role="status" aria-label="Loading your programmes" />;
  return <MyPrograms programs={programs} onAddProgram={onBrowse} onChanged={() => void load()} />;
}
