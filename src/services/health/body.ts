import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/core/database/client';
import { GIRTHS, type BodyMeasure } from '@/lib/body';
import { toKg } from '@/lib/units';

export interface BodyEntry {
  id: string;
  measure: BodyMeasure;
  day: string;
  value: number;
}

const HEALTH = { weight: 'WEIGHT', fat: 'BODY_FAT' } as const;
const GIRTH = 'GIRTH';
const GOAL = 'WEIGHT_GOAL';
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const isGirth = (part: string | null): part is (typeof GIRTHS)[number] => (GIRTHS as readonly string[]).includes(part ?? '');

/** Everything a person has measured, oldest first, and the weight they want to reach. */
export async function bodyOf(userId: string): Promise<{ entries: BodyEntry[]; goal: number | null }> {
  const [health, girths, goal] = await Promise.all([
    prisma.health_data.findMany({
      where: { userId, dataType: { in: ['WEIGHT', 'BODY_FAT'] } },
      select: { id: true, dataType: true, value: true, unit: true, recordedAt: true },
      orderBy: { recordedAt: 'desc' },
      take: 2000,
    }),
    prisma.progress_metrics.findMany({
      where: { userId, metricType: GIRTH },
      select: { id: true, bodyPart: true, value: true, recordedAt: true },
      orderBy: { recordedAt: 'desc' },
      take: 2000,
    }),
    prisma.progress_metrics.findFirst({ where: { userId, metricType: GOAL }, orderBy: { createdAt: 'desc' }, select: { value: true } }),
  ]);
  const entries: BodyEntry[] = health.map((h) => ({
    id: h.id,
    measure: h.dataType === 'WEIGHT' ? 'weight' : 'fat',
    day: dayOf(h.recordedAt),
    value: h.dataType === 'WEIGHT' ? toKg(h.value, /^lb/i.test(h.unit) ? 'LB' : 'KG') : h.value,
  }));
  for (const g of girths) {
    if (isGirth(g.bodyPart)) entries.push({ id: g.id, measure: g.bodyPart, day: dayOf(g.recordedAt), value: g.value });
  }
  return { entries: entries.sort((a, b) => a.day.localeCompare(b.day)), goal: goal && goal.value > 0 ? goal.value : null };
}

/** Save the measurements of a day. Measuring twice on a day keeps the last one. */
export async function saveBody(userId: string, day: string, values: Partial<Record<BodyMeasure, number>>): Promise<void> {
  const thatDay = { gte: new Date(`${day}T00:00:00.000Z`), lte: new Date(`${day}T23:59:59.999Z`) };
  const recordedAt = new Date(`${day}T12:00:00.000Z`);
  await prisma.$transaction(
    (Object.entries(values) as [BodyMeasure, number][]).flatMap(([measure, value]): Prisma.PrismaPromise<unknown>[] => {
      const id = crypto.randomUUID();
      if (measure === 'weight' || measure === 'fat') {
        const dataType = HEALTH[measure];
        return [
          prisma.health_data.deleteMany({ where: { userId, dataType, recordedAt: thatDay, source: 'MANUAL' } }),
          prisma.health_data.create({
            data: { id, userId, dataType, value, unit: measure === 'weight' ? 'KG' : '%', source: 'MANUAL', recordedAt },
          }),
        ];
      }
      return [
        prisma.progress_metrics.deleteMany({ where: { userId, metricType: GIRTH, bodyPart: measure, recordedAt: thatDay } }),
        prisma.progress_metrics.create({ data: { id, userId, metricType: GIRTH, bodyPart: measure, value, unit: 'cm', recordedAt } }),
      ];
    })
  );
}

/** The weight to reach, in kilograms; null removes it. */
export async function saveWeightGoal(userId: string, value: number | null): Promise<void> {
  await prisma.$transaction([
    prisma.progress_metrics.deleteMany({ where: { userId, metricType: GOAL } }),
    ...(value ? [prisma.progress_metrics.create({ data: { id: crypto.randomUUID(), userId, metricType: GOAL, value, unit: 'kg' } })] : []),
  ]);
}

/** False when it is not theirs or no longer there. */
export async function deleteBody(userId: string, id: string): Promise<boolean> {
  const [health, girth] = await prisma.$transaction([
    prisma.health_data.deleteMany({ where: { id, userId } }),
    prisma.progress_metrics.deleteMany({ where: { id, userId, metricType: GIRTH } }),
  ]);
  return health.count + girth.count > 0;
}
