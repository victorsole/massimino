'use client';

import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Finished, WorkoutStore } from '@/lib/workout/store';
import { SaveRoutine } from './save_routine';

interface Achievement {
  id: string;
  name: string;
  description: string;
}

/** What was done, right after finishing. */
export function Summary({ store, finished, onHistory }: { store: WorkoutStore; finished: Finished; onHistory: () => void }) {
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [saved, setSaved] = useState(false);
  const ids = finished.achievements.join(',');

  useEffect(() => {
    if (!ids) return;
    fetch(`/api/achievements?ids=${encodeURIComponent(ids)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setAchievements(data?.data?.achievements ?? []))
      .catch(() => {});
  }, [ids]);

  const facts: [string, string][] = [
    ['Time', finished.minutes >= 60 ? `${Math.floor(finished.minutes / 60)} h ${finished.minutes % 60} min` : `${finished.minutes} min`],
    ['Sets', String(finished.sets)],
    ...(finished.volume > 0 ? [['Volume', `${finished.volume.toLocaleString('en-GB')} ${finished.unit}`] as [string, string]] : []),
    ...(finished.records > 0 ? [['Records', String(finished.records)] as [string, string]] : []),
    ...(finished.xp ? [['Points', `+${finished.xp} XP`] as [string, string]] : []),
  ];

  return (
    <section aria-label="Workout finished" className="mx-auto max-w-3xl space-y-4 rounded-card border bg-card p-5">
      <div>
        <h2 className="text-xl font-semibold">Workout finished. Well done!</h2>
        {finished.title && <p className="text-muted-foreground">{finished.title}</p>}
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {facts.map(([name, value]) => (
          <div key={name} className="rounded-xl bg-muted p-3">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {finished.programme?.finished && (
        <p className="rounded-xl bg-accent p-3">You finished {finished.programme.name}. Choose your next programme when you are ready.</p>
      )}
      {achievements.length > 0 && (
        <ul className="space-y-2">
          {achievements.map((a) => (
            <li key={a.id} className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-amber-900">
              <Trophy className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <span><strong className="block">{a.name}</strong><span className="text-sm">{a.description}</span></span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" onClick={store.closeSummary}>Done</Button>
        <Button variant="outline" className="h-11" onClick={onHistory}>See it in History</Button>
        {finished.blocks.length > 0 && !saved && (
          <SaveRoutine blocks={finished.blocks} name={finished.title} onSaved={() => { setSaved(true); void store.load(); }} />
        )}
      </div>
    </section>
  );
}
