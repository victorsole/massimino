import { AlertTriangle, BarChart3, Dumbbell, OctagonAlert } from 'lucide-react';
import type { ProgrammeOverview } from '@/services/workout/overview';
import type { SafetyList } from '@/lib/programme_facts';
import { PROGRAM_CATEGORY_COLORS } from '@/types/program';

/** The stop signs come first on a phone too: they are read before the first session. */
export function ProgramSafety({ lists }: { lists: SafetyList[] }) {
  return lists.map((list) => {
    const stop = list.tone === 'stop';
    const Icon = stop ? OctagonAlert : AlertTriangle;
    return (
      <section
        key={list.title}
        className={`rounded-card border p-4 text-sm ${stop ? 'border-red-300 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}
      >
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          {list.title}
        </h2>
        <ul className="list-disc space-y-1 pl-5">
          {list.items.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>
    );
  });
}

export function ProgramSidebar({ programme }: { programme: ProgrammeOverview }) {
  const { athlete, facts } = programme;
  const colours = PROGRAM_CATEGORY_COLORS[programme.category];
  const weeks = programme.duration.replace(/\s*weeks?\b.*$/i, '');
  const stats = [
    [weeks !== programme.duration && weeks, weeks === '1' ? 'Week' : 'Weeks'],
    [programme.perWeek, programme.perWeek === '1' ? 'Workout a week' : 'Workouts a week'],
    [facts.minutes?.replace(' min', ''), 'Minutes'],
    [programme.workouts || null, 'Workouts in total'],
  ].filter(([value]) => value);

  return (
    <aside className="space-y-5">
      {athlete && (
        <section
          className="rounded-card p-5 text-white"
          style={{ background: `linear-gradient(135deg, ${colours.gradient_start.replace('0.82', '1')} 0%, ${colours.gradient_end.replace('0.82', '1')} 100%)` }}
        >
          <h2 className="text-base font-bold">{athlete.name}</h2>
          {athlete.achievements && <p className="text-sm opacity-90">{athlete.achievements}</p>}
          {athlete.training_philosophy && (
            <p className="mt-3 border-l-2 border-white/40 pl-3.5 text-sm italic">{athlete.training_philosophy}</p>
          )}
        </section>
      )}

      {stats.length > 0 && (
        <section className="rounded-card bg-card p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <BarChart3 className="h-4 w-4" aria-hidden />
            In numbers
          </h2>
          <dl className="grid grid-cols-2 gap-3">
            {stats.map(([value, label]) => (
              <div key={String(label)} className="flex flex-col-reverse rounded-field bg-brand-secondary p-3 text-center">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums text-brand-primary">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {facts.equipment.length + facts.extras.length > 0 && (
        <section className="rounded-card bg-card p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Dumbbell className="h-4 w-4" aria-hidden />
            Equipment
          </h2>
          <Items items={facts.equipment} className="border-brand-primary text-brand-primary" />
          {facts.extras.length > 0 && (
            <>
              <h3 className="mb-2 mt-4 text-xs text-muted-foreground">Useful, not needed</h3>
              <Items items={facts.extras} className="border-transparent" />
            </>
          )}
        </section>
      )}

      <ProgramSafety lists={facts.safety.filter((list) => list.tone === 'care')} />
    </aside>
  );
}

const Items = ({ items, className }: { items: string[]; className: string }) => (
  <ul className="flex flex-wrap gap-2">
    {items.map((item) => (
      <li key={item} className={`rounded-field border bg-brand-secondary px-3 py-2 text-xs ${className}`}>{item}</li>
    ))}
  </ul>
);
