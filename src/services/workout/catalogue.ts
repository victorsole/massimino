import { prisma } from '@/core/database/client';
import { shortText } from '@/lib/programme_page';
import { withProgrammeTexts } from '@/services/workout/programme_text';

export interface CatalogueProgramme {
  id: string;
  name: string;
  summary: string;
  duration: string;
  level: string;
  updatedAt: Date;
}

// The names and the order of the filters in Browse Programs
const GROUPS: [string, string][] = [
  ['ATHLETE', 'Train Like A Master'],
  ['PERIODIZATION', 'Periodization Templates'],
  ['LIFESTYLE', 'Lifestyle Programs'],
  ['COMPONENT', 'Movement Essentials'],
  ['CASTELLERS', 'Colles Castelleres'],
  ['MEDICAL_CONDITION', 'Medical Conditions'],
];
const MORE = 'More Programs';

/** Every programme anyone may read, in the groups people know from the workout log. */
export async function publicProgrammes(): Promise<{ title: string; programmes: CatalogueProgramme[] }[]> {
  const rows = withProgrammeTexts(
    await prisma.program_templates.findMany({
      where: { isActive: true, isPublic: true },
      select: { id: true, name: true, description: true, duration: true, difficulty: true, programType: true, templateData: true, updatedAt: true },
      orderBy: [{ rating: 'desc' }, { name: 'asc' }],
    })
  );
  // The main castellers programme is stored as "custom"
  const groupOf = (row: (typeof rows)[number]) =>
    GROUPS.find(([type]) => type === (row.id === 'castellers' ? 'CASTELLERS' : row.programType))?.[1] ?? MORE;

  return [...GROUPS.map(([, title]) => title), MORE]
    .map((title) => ({
      title,
      programmes: rows
        .filter((row) => groupOf(row) === title)
        .map((row) => ({
          id: row.id,
          name: row.name,
          summary: shortText(row.description ?? '', 180),
          duration: row.duration.toLowerCase(),
          level: row.difficulty.charAt(0) + row.difficulty.slice(1).toLowerCase(),
          updatedAt: row.updatedAt,
        })),
    }))
    .filter((group) => group.programmes.length > 0);
}
