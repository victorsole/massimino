import Link from 'next/link';
import { capital, musclePath, MUSCLES } from '@/lib/exercise_page';

export function MuscleLinks({ title, except }: { title: string; except?: string }) {
  return (
    <nav aria-labelledby="muscles" className="mt-12">
      <h2 id="muscles" className="text-xl font-bold">{title}</h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {MUSCLES.filter((muscle) => muscle !== except).map((muscle) => (
          <li key={muscle}>
            <Link href={musclePath(muscle)} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-medium hover:border-brand-primary">
              {capital(muscle)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
