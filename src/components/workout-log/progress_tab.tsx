'use client';

import { useCallback, useEffect, useState } from 'react';
import { LineChart } from '@/components/charts/line_chart';
import { WeekBars } from '@/components/charts/week_bars';
import { YearMap } from '@/components/charts/year_map';
import { shortDay } from '@/components/charts/use_width';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { calculateEpley1RM } from '@/core/utils/fitness';
import { fromKg, getWeightPreference, volumeForDisplay, weightForDisplay, type WeightPreference } from '@/lib/units';
import { formatClock, formatNumber, parseNumber } from '@/lib/workout/numbers';
import { measuresOf, type ExerciseDay, type Measure } from '@/lib/workout/progress';
import { localDay } from '@/lib/workout/store';
import type { progressFor } from '@/services/workout/progress';
import { Choices } from './session/choices';

type Progress = Awaited<ReturnType<typeof progressFor>>;
interface Lift {
  id: string;
  exerciseId: string;
  value: number;
  unit: string;
  reps: number | null;
  achievedAt: string;
  exercises: { name: string } | null;
}

const card = 'rounded-card border bg-card p-4 sm:p-5';
const get = (url: string) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const MEASURE_TEXT: Record<Measure, string> = {
  max: 'Estimated maximum', weight: 'Heaviest set', time: 'Longest set', reps: 'Most repetitions', volume: 'Volume of the day',
};

/** One exercise over time. */
function ExerciseChart({ exercises, preference }: { exercises: Progress['exercises']; preference: WeightPreference }) {
  const [id, setId] = useState(exercises[0].id);
  const [days, setDays] = useState<ExerciseDay[] | null>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);

  useEffect(() => {
    let open = true;
    setDays(null);
    void get(`/api/workout/progress?exercise=${encodeURIComponent(id)}`).then((answer) => open && setDays(answer?.data?.days ?? []));
    return () => { open = false; };
  }, [id]);

  const possible = days ? measuresOf(days) : [];
  const shown = measure && possible.includes(measure) ? measure : possible[0];
  const isWeight = shown === 'max' || shown === 'weight' || shown === 'volume';
  const points = shown && days
    ? days.filter((d) => (d[shown] ?? 0) > 0).map((d) => ({ day: d.day, value: isWeight ? fromKg(d[shown]!, preference) : d[shown]! }))
    : [];
  const format = (v: number) => shown === 'time' ? formatClock(v) : shown === 'reps' ? formatNumber(v)
    : `${shown === 'volume' ? Math.round(v).toLocaleString('en-GB') : formatNumber(v)} ${preference}`;
  const best = points.reduce<(typeof points)[number] | null>((top, p) => (!top || p.value > top.value ? p : top), null);

  return (
    <section className={card} aria-label="Progress of an exercise">
      <h2 className="mb-3 text-lg font-semibold">Are you getting stronger?</h2>
      <select aria-label="Exercise" value={id} onChange={(e) => setId(e.target.value)} className="mb-3 h-11 w-full rounded-field border border-input bg-background px-3 text-base">
        {exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
      {!days ? (
        <div className="h-56 animate-pulse rounded-xl bg-muted" role="status" aria-label="Loading" />
      ) : !shown ? (
        <p className="py-6 text-center text-muted-foreground">This exercise could not be drawn. Try another one.</p>
      ) : (
        <>
          {possible.length > 1 && (
            <div className="mb-3"><Choices label="What to show" options={possible.map((m) => ({ value: m, text: MEASURE_TEXT[m] }))} value={shown} onChoose={(m) => m && setMeasure(m)} /></div>
          )}
          {best && <p className="mb-2 text-sm"><strong className="text-xl tabular-nums">{format(best.value)}</strong> <span className="text-muted-foreground">your best, on {shortDay(best.day)}</span></p>}
          <LineChart label={MEASURE_TEXT[shown]} points={points} pointName={MEASURE_TEXT[shown]} format={format} />
          {points.length === 1 && <p className="text-sm text-muted-foreground">Do it again and a line will show how it changes.</p>}
          {shown === 'max' && <p className="mt-1 text-xs text-muted-foreground">Estimated from your sets of up to 12 repetitions with the Epley formula. Warm-ups are left out.</p>}
          <details className="mt-2">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand-primary">Show as a table</summary>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th scope="col" className="py-1 font-medium">Day</th><th scope="col" className="py-1 text-right font-medium">{MEASURE_TEXT[shown]}</th></tr></thead>
              <tbody>{[...points].reverse().map((p) => <tr key={p.day} className="border-t"><td className="py-1.5">{p.day.split('-').reverse().join('/')}</td><td className="py-1.5 text-right tabular-nums">{format(p.value)}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}

/** Sets per muscle this week as a bar, with a mark where the last four weeks were. */
function Muscles({ muscles }: { muscles: Progress['muscles'] }) {
  const most = Math.max(...muscles.flatMap((m) => [m.thisWeek, m.before]), 1);
  return (
    <section className={card} aria-label="Sets per muscle">
      <h2 className="text-lg font-semibold">Which muscles did you train this week?</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        Sets per muscle. The line marks your average of the four weeks before. A muscle that helps counts as half a set.
      </p>
      <ul className="space-y-2">
        {muscles.map((m) => (
          <li key={m.muscle} className="grid grid-cols-[6rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm">
            <span>{m.muscle}</span>
            <span className="relative h-5 rounded bg-muted" aria-hidden>
              <span className="absolute inset-y-0 left-0 rounded bg-brand-primary" style={{ width: `${(m.thisWeek / most) * 100}%` }} />
              {m.before > 0 && <span className="absolute -inset-y-0.5 w-[3px] rounded bg-amber-700 ring-2 ring-card" style={{ left: `calc(${(m.before / most) * 100}% - 3px)` }} />}
            </span>
            <span className="text-right font-semibold tabular-nums">{formatNumber(m.thisWeek)}<span className="sr-only"> sets, {formatNumber(m.before)} a week before</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What somebody could lift once, and what that means for lighter sets. */
function MaxCalculator({ preference }: { preference: WeightPreference }) {
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [w, r] = [parseNumber(weight), parseNumber(reps)];
  const max = w && r && w > 0 && r >= 1 && r <= 30 ? calculateEpley1RM(w, r) : null;
  return (
    <section className={card}>
      <h2 className="mb-3 text-lg font-semibold">One-repetition maximum</h2>
      <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
        <div><label htmlFor="max-weight" className="mb-1 block text-sm font-medium">Weight ({preference})</label><Input id="max-weight" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className="h-11 text-base" /></div>
        <div><label htmlFor="max-reps" className="mb-1 block text-sm font-medium">Repetitions</label><Input id="max-reps" inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} className="h-11 text-base" /></div>
      </div>
      <output className="mt-3 block">
        {max ? <>Estimated maximum: <strong>{formatNumber(max)} {preference}</strong></> : <span className="text-muted-foreground">Enter a weight and how many times you lifted it.</span>}
      </output>
      {max && (
        <dl className="mt-2 grid grid-cols-4 gap-2 text-center text-sm sm:grid-cols-8">
          {[95, 90, 85, 80, 75, 70, 65, 60].map((p) => (
            <div key={p} className="rounded-lg bg-muted py-1.5"><dt className="text-xs text-muted-foreground">{p}%</dt><dd className="font-semibold tabular-nums">{formatNumber((max * p) / 100)}</dd></div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function ProgressTab() {
  const [data, setData] = useState<Progress | null>(null);
  const [lifts, setLifts] = useState<Lift[]>([]);
  const [failed, setFailed] = useState(false);
  const [preference, setPreference] = useState<WeightPreference>('kg');
  const [what, setWhat] = useState<'workouts' | 'sets' | 'volumeKg'>('sets');
  const [allLifts, setAllLifts] = useState(false);
  const today = localDay(new Date());

  const load = useCallback(async () => {
    const [progress, records] = await Promise.all([get(`/api/workout/progress?today=${localDay(new Date())}`), get('/api/workout/records')]);
    setFailed(!progress);
    if (progress) setData(progress.data);
    setLifts(records?.records ?? []);
  }, []);
  useEffect(() => {
    setPreference(getWeightPreference());
    void load();
  }, [load]);

  if (failed && !data) {
    return <div className={`${card} mx-auto max-w-3xl text-center`}><p>Your progress could not be loaded.</p><Button className="mt-3 h-11" onClick={() => void load()}>Try again</Button></div>;
  }
  if (!data) {
    return <div className="mx-auto max-w-3xl space-y-4" role="status" aria-label="Loading your progress"><div className="h-32 animate-pulse rounded-card bg-muted" /><div className="h-64 animate-pulse rounded-card bg-muted" /></div>;
  }
  if (data.exercises.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <p className={`${card} text-center text-muted-foreground`}>No sets yet. After your first workout you will see here how much you train, which muscles, and whether you are getting stronger.</p>
        <MaxCalculator preference={preference} />
      </div>
    );
  }

  const [now, before] = [data.weeks[data.weeks.length - 1], data.weeks[data.weeks.length - 2]];
  const text = (key: typeof what, value: number) => key === 'volumeKg'
    ? `${volumeForDisplay(value, preference).toLocaleString('en-GB')} ${preference}`
    : `${value} ${key === 'workouts' ? (value === 1 ? 'workout' : 'workouts') : value === 1 ? 'set' : 'sets'}`;
  const tile = (name: string, key: typeof what) => (
    <div key={key} className="rounded-xl bg-muted p-3">
      <dt className="text-xs text-muted-foreground">{name} this week</dt>
      <dd>
        <span className="block text-xl font-semibold tabular-nums">{key === 'volumeKg' ? text(key, now[key]) : now[key]}</span>
        <span className="text-xs text-muted-foreground">{text(key, before[key])} last week</span>
      </dd>
    </div>
  );
  // The best of each exercise: records may also be written by hand
  const best = new Map<string, Lift>();
  for (const l of lifts) {
    const top = best.get(l.exerciseId);
    if (!top || l.value > top.value) best.set(l.exerciseId, l);
  }
  const top = Array.from(best.values());

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <section className={card} aria-label="This week">
        <h2 className="mb-3 text-lg font-semibold">
          {data.streak > 1 ? `${data.streak} weeks in a row with a workout` : now.workouts > 0 ? 'You trained this week' : 'No workout yet this week'}
        </h2>
        <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">{tile('Workouts', 'workouts')}{tile('Sets', 'sets')}{tile('Volume', 'volumeKg')}</dl>
        <div className="mt-5">
          <div className="mb-3"><Choices label="What to compare by week" options={[{ value: 'workouts', text: 'Workouts' }, { value: 'sets', text: 'Sets' }, { value: 'volumeKg', text: 'Volume' }]} value={what} onChoose={(w) => w && setWhat(w)} /></div>
          <WeekBars label="The last twelve weeks" weeks={data.weeks.map((w) => ({ week: w.week, value: w[what] }))} format={(v) => text(what, v)} />
        </div>
      </section>
      <ExerciseChart exercises={data.exercises} preference={preference} />
      <Muscles muscles={data.muscles} />
      <section className={card} aria-label="Your year"><h2 className="mb-2 text-lg font-semibold">Your year</h2><YearMap days={data.days} today={today} /></section>

      {top.length > 0 && (
        <section className={card}>
          <h2 className="mb-2 text-lg font-semibold">Top lifts</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th scope="col" className="py-1 font-medium">Exercise</th><th scope="col" className="py-1 text-right font-medium">Best set</th><th scope="col" className="py-1 text-right font-medium">Day</th></tr></thead>
            <tbody>
              {(allLifts ? top : top.slice(0, 8)).map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="py-2 pr-2">{l.exercises?.name ?? 'Exercise'}</td>
                  <td className="whitespace-nowrap py-2 text-right font-semibold tabular-nums">{formatNumber(weightForDisplay(l.value, l.unit.toUpperCase(), preference))} {preference}{l.reps ? ` × ${l.reps}` : ''}</td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right text-muted-foreground">{shortDay(l.achievedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {top.length > 8 && <button type="button" className="min-h-11 text-sm font-medium text-brand-primary underline underline-offset-2" onClick={() => setAllLifts(!allLifts)}>{allLifts ? 'Show less' : `Show all ${top.length}`}</button>}
        </section>
      )}
      <MaxCalculator preference={preference} />
    </div>
  );
}
