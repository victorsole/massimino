import type { Session } from 'next-auth';
import { prisma } from '@/core/database/client';
import { programmeFacts, type ProgrammeFacts } from '@/lib/programme_facts';
import { totalWorkouts } from '@/lib/programme_sessions';
import { withoutMarks } from '@/lib/programme_page';
import { programmeWeeks, type ProgrammeDay } from '@/lib/programme_today';
import { withProgrammeText } from '@/services/workout/programme_text';
import { canOpenProgramme } from '@/services/workout/template_access';
import { inLibrary, PROGRAMME, type PlanExercise } from '@/services/workout/today';
import type { AthleteInfo, ProgramCategory } from '@/types/program';

export interface OverviewWeek {
  label: string;
  note: string;
  days: (Omit<ProgrammeDay, 'exercises'> & { exercises: PlanExercise[] })[];
}

export interface ProgrammeOverview {
  id: string;
  name: string;
  description: string;
  duration: string;
  level: string;
  category: ProgramCategory;
  athlete: AthleteInfo | null;
  facts: ProgrammeFacts;
  weeks: OverviewWeek[];
  /** "3", or "2-4" when weeks differ. */
  perWeek: string | null;
  workouts: number;
  following: boolean;
  updatedAt: Date;
}

function categoryOf(data: any, athlete: AthleteInfo | null): ProgramCategory {
  const audience = String(data?.metadata?.target_audience ?? '').toLowerCase();
  if (athlete) return 'celebrity';
  if (data?.sport_demands) return 'sport';
  return data?.exercises_to_avoid || /postpartum|stress|medical/.test(audience) ? 'lifestyle' : 'goal';
}

/** A programme for its own page. Null when it does not exist or this person may not see it. */
export async function programmeOverview(id: string, session: Session | null): Promise<ProgrammeOverview | null> {
  const row = await prisma.program_templates.findUnique({
    where: { id },
    include: { ...PROGRAMME, legendary_athlete: { select: { name: true, eraLabel: true, imageUrl: true } } },
  });
  if (!row || !(await canOpenProgramme(row, session))) return null;

  const programme = withProgrammeText(row);
  const data = programme.templateData as any;
  const groups = programmeWeeks(programme);
  const [found, followed] = await Promise.all([
    inLibrary(groups.flatMap((g) => g.days.flatMap((d) => d.exercises))),
    session?.user?.id
      ? prisma.program_subscriptions.findFirst({ where: { userId: session.user.id, programId: id, isActive: true }, select: { id: true } })
      : null,
  ]);
  let next = 0;
  const weeks = groups.map((g) => ({
    label: g.label,
    note: g.note,
    // The name stays as the programme writes it; the library adds the picture
    days: g.days.map((d) => ({ ...d, exercises: d.exercises.map((e) => ({ ...found[next++]!, name: e.name })) })),
  }));

  const inText = data?.program_philosophy?.athlete_info ?? null;
  const athlete: AthleteInfo | null = programme.legendary_athlete
    ? {
        name: programme.legendary_athlete.name,
        achievements: programme.legendary_athlete.eraLabel ?? '',
        training_philosophy: inText?.training_philosophy ?? '',
        image_url: programme.legendary_athlete.imageUrl ?? undefined,
      }
    : inText;
  const counts = groups.map((g) => g.days.length);
  const [fewest, most] = [Math.min(...counts), Math.max(...counts)];

  return {
    id,
    name: programme.name,
    description: withoutMarks(programme.description ?? ''),
    duration: programme.duration,
    level: programme.difficulty.charAt(0) + programme.difficulty.slice(1).toLowerCase(),
    category: categoryOf(data, athlete),
    athlete,
    facts: programmeFacts(data),
    weeks,
    perWeek: counts.length === 0 ? null : fewest === most ? `${most}` : `${fewest}-${most}`,
    workouts: totalWorkouts(programme),
    following: Boolean(followed),
    updatedAt: row.updatedAt,
  };
}
