import { prisma } from '@/core/database';

export interface BestLift {
  id: string;
  exerciseId: string;
  exercise: string;
  value: number;
  unit: string;
  reps: number;
  achievedAt: Date;
}

const inKg = (value: number, unit: string) => (unit === 'LB' ? value * 0.45359237 : value);

/** The heaviest logged set of each exercise, heaviest first. Bodyweight sets (0 kg) are left out. */
export async function getBestLifts(userId: string): Promise<BestLift[]> {
  const sets = await prisma.workout_log_entries.findMany({
    where: { userId, isWarmup: false },
    select: {
      id: true, exerciseId: true, weight: true, unit: true, reps: true, date: true,
      exercises: { select: { name: true } },
    },
  });

  const best = new Map<string, BestLift>();
  for (const set of sets) {
    // A set may hold several weights ("40,45,50"): take the heaviest
    const value = Math.max(...set.weight.split(',').map((w) => parseFloat(w) || 0));
    if (value <= 0) continue;
    const current = best.get(set.exerciseId);
    if (current && inKg(current.value, current.unit) >= inKg(value, set.unit)) continue;
    best.set(set.exerciseId, {
      id: set.id,
      exerciseId: set.exerciseId,
      exercise: set.exercises.name.replace(/\s+/g, ' ').trim(),
      value,
      unit: set.unit,
      reps: set.reps,
      achievedAt: set.date,
    });
  }
  return Array.from(best.values()).sort((a, b) => inKg(b.value, b.unit) - inKg(a.value, a.unit));
}
