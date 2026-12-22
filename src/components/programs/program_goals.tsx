import { Check, Target, X } from 'lucide-react';

interface ProgramGoalsProps {
  goals: string[];
  notGoals: string[];
}

export function ProgramGoals({ goals, notGoals }: ProgramGoalsProps) {
  if (goals.length === 0) return null;
  return (
    <section className="mb-6 rounded-card bg-card p-5 shadow-sm sm:p-6">
      <h2 className="mb-3 flex items-center gap-2.5 text-base font-bold">
        <Target className="h-5 w-5 text-brand-primary" aria-hidden />
        {goals.length === 1 ? 'Goal' : 'Goals'}
      </h2>
      <ul className="divide-y divide-border">
        {goals.map((goal) => (
          <li key={goal} className="flex gap-3 py-2.5 text-sm">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-primary" aria-hidden />
            {goal}
          </li>
        ))}
      </ul>
      {notGoals.length > 0 && (
        <>
          <h3 className="mb-1 mt-4 text-sm font-semibold">What it will not do</h3>
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {notGoals.map((goal) => (
              <li key={goal} className="flex gap-3">
                <X className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {goal}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
