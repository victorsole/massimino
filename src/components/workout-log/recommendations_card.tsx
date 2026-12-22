'use client';

import { useEffect, useState } from 'react';

interface Recommendations {
  fitness_level: string;
  recommended_volume: number;
  recommended_frequency: number;
  training_phase: string;
  coaching_cues?: string[];
}

/** How much to train, from the level in the profile. Closed until somebody wants it. */
export function RecommendationsCard() {
  const [advice, setAdvice] = useState<Recommendations | null>(null);
  useEffect(() => {
    let open = true;
    fetch('/api/workout/recommendations')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => open && setAdvice(data?.recommendations ?? null))
      .catch(() => {});
    return () => { open = false; };
  }, []);

  if (!advice) return null;
  const facts = [
    ['Volume', `${advice.recommended_volume} sets`, 'per session'],
    ['Frequency', `${advice.recommended_frequency}×`, 'per week'],
    ['Phase', advice.training_phase, 'training focus'],
  ];
  return (
    <details className="group mx-auto max-w-3xl rounded-card border bg-card p-4 sm:p-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
        Your personalised recommendations
        <span className="mdi mdi-chevron-down text-xl transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <p className="text-sm text-muted-foreground">Based on your {advice.fitness_level.toLowerCase()} fitness level</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">
        {facts.map(([name, value, unit]) => (
          <div key={name} className="rounded-xl bg-muted p-3">
            <dt className="text-xs text-muted-foreground">{name}</dt>
            <dd className="text-lg font-semibold">{value} <span className="text-xs font-normal text-muted-foreground">{unit}</span></dd>
          </div>
        ))}
      </dl>
      {advice.coaching_cues && advice.coaching_cues.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          {advice.coaching_cues.map((cue) => <li key={cue}>{cue}</li>)}
        </ul>
      )}
    </details>
  );
}
