'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { LineChart } from '@/components/charts/line_chart';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BODY_MEASURES, bodyForDisplay, bodyProblem, bodyToStore, bodyUnit, GIRTHS, sevenDayAverage, type BodyMeasure } from '@/lib/body';
import { confirmAction, notify } from '@/lib/notify';
import { getWeightPreference, type WeightPreference } from '@/lib/units';
import { formatNumber, parseNumber } from '@/lib/workout/numbers';
import { localDay } from '@/lib/workout/store';
import type { BodyEntry } from '@/services/health/body';
import { Choices } from './session/choices';

const card = 'rounded-card border bg-card p-4 sm:p-5';
const MEASURES = Object.keys(BODY_MEASURES) as BodyMeasure[];
const RANGES = [{ value: 30, text: '1 month' }, { value: 90, text: '3 months' }, { value: 365, text: '1 year' }, { value: 100_000, text: 'All' }];
type Body = { entries: BodyEntry[]; goal: number | null };

/** Send a change; the answer is everything again. Null when it was not saved, and the person knows why. */
async function change(method: 'POST' | 'DELETE', url: string, body?: unknown): Promise<Body | null> {
  const res = await fetch(url, { method, ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => null);
  const answer = await res?.json().catch(() => null);
  if (res?.ok) return answer.data;
  notify(answer?.error?.message ?? 'This could not be saved. Please try again.', 'error');
  return null;
}

export function BodyMetricsTab() {
  const [body, setBody] = useState<Body | null>(null);
  const [failed, setFailed] = useState(false);
  const [preference, setPreference] = useState<WeightPreference>('kg');
  const [day, setDay] = useState(() => localDay(new Date()));
  const [typed, setTyped] = useState<Partial<Record<BodyMeasure, string>>>({});
  const [busy, setBusy] = useState(false);
  const [measure, setMeasure] = useState<BodyMeasure>('weight');
  const [range, setRange] = useState(90);
  const [goal, setGoal] = useState<string | null>(null);
  const [shown, setShown] = useState(10);

  const load = useCallback(async () => {
    const answer = await fetch('/api/health/body').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    setFailed(!answer);
    if (answer) setBody(answer.data);
  }, []);
  useEffect(() => {
    setPreference(getWeightPreference());
    void load();
  }, [load]);

  const show = (m: BodyMeasure, value: number) => {
    const unit = bodyUnit(m, preference);
    return `${formatNumber(bodyForDisplay(m, value, preference))}${unit === '%' ? '%' : ` ${unit}`}`;
  };
  const series = useMemo(() => (body?.entries ?? []).filter((e) => e.measure === measure), [body, measure]);
  const since = localDay(new Date(Date.now() - range * 86_400_000));
  const points = series.filter((e) => range > 10_000 || e.day >= since).map((e) => ({ day: e.day, value: bodyForDisplay(measure, e.value, preference) }));
  const unit = bodyUnit(measure, preference);
  const latest = series[series.length - 1];
  const change30 = (() => {
    if (!latest) return null;
    const month = localDay(new Date(Date.parse(latest.day) - 30 * 86_400_000));
    const before = series.filter((e) => e.day >= month && e.id !== latest.id)[0];
    return before ? bodyForDisplay(measure, latest.value, preference) - bodyForDisplay(measure, before.value, preference) : null;
  })();

  if (failed && !body) {
    return <div className={`${card} mx-auto max-w-3xl text-center`}><p>Your measurements could not be loaded.</p><Button className="mt-3 h-11" onClick={() => void load()}>Try again</Button></div>;
  }
  if (!body) return <div className="mx-auto h-64 max-w-3xl animate-pulse rounded-card bg-muted" role="status" aria-label="Loading your measurements" />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const values: Partial<Record<BodyMeasure, number>> = {};
    for (const m of MEASURES) {
      if (!typed[m]?.trim()) continue;
      const number = parseNumber(typed[m]);
      const stored = number === null ? NaN : bodyToStore(m, number, preference);
      const problem = number === null ? `Check the number for ${BODY_MEASURES[m].toLowerCase()}.` : bodyProblem(m, stored);
      if (problem) { notify(problem, 'error'); return; }
      values[m] = stored;
    }
    const names = Object.keys(values) as BodyMeasure[];
    if (names.length === 0) { notify('Enter at least one measurement.', 'info'); return; }
    setBusy(true);
    const next = await change('POST', '/api/health/body', { day, values });
    setBusy(false);
    if (!next) return;
    setBody(next);
    setTyped({});
    setMeasure(names[0]);
    notify('Saved.', 'success');
  };
  const saveGoal = async (value: number | null) => {
    const next = await change('POST', '/api/health/body', { goal: value });
    if (!next) return;
    setBody(next);
    setGoal(null);
  };
  const field = (m: BodyMeasure) => (
    <div key={m}>
      <label htmlFor={`body-${m}`} className="mb-1 block text-sm font-medium">{BODY_MEASURES[m]} ({bodyUnit(m, preference)})</label>
      <Input id={`body-${m}`} inputMode="decimal" autoComplete="off" value={typed[m] ?? ''} onChange={(e) => setTyped({ ...typed, [m]: e.target.value })} className="h-11 text-base" />
    </div>
  );
  const entries = [...body.entries].reverse();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <form className={card} onSubmit={(e) => void submit(e)}>
        <h2 className="mb-3 text-lg font-semibold">Add a measurement</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {field('weight')}
          {field('fat')}
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="body-day" className="mb-1 block text-sm font-medium">Day</label>
            <Input id="body-day" type="date" required max={localDay(new Date())} value={day} onChange={(e) => setDay(e.target.value)} className="h-11 text-base" />
          </div>
        </div>
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-brand-primary">Waist, chest, hips, arm and thigh</summary>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{GIRTHS.map(field)}</div>
        </details>
        <Button type="submit" className="mt-3 h-11 w-full sm:w-auto" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
      </form>

      <section className={card} aria-label="How it changes">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <select aria-label="Measurement" value={measure} onChange={(e) => setMeasure(e.target.value as BodyMeasure)} className="h-11 rounded-field border border-input bg-background px-3 text-base font-semibold">
            {MEASURES.map((m) => <option key={m} value={m}>{BODY_MEASURES[m]}</option>)}
          </select>
          <Choices label="Period" options={RANGES} value={range} onChoose={(r) => r && setRange(r)} />
        </div>
        {latest && (
          <p className="mb-3">
            <strong className="text-2xl tabular-nums">{show(measure, latest.value)}</strong>{' '}
            <span className="text-sm text-muted-foreground">
              {new Date(latest.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
              {change30 !== null && `, ${change30 === 0 ? 'the same as' : `${formatNumber(Math.abs(change30))} ${unit} ${change30 > 0 ? 'more than' : 'less than'}`} 30 days before`}
            </span>
          </p>
        )}
        {points.length === 0 ? (
          <p className="py-6 text-center text-muted-foreground">{latest ? 'Nothing in this period.' : 'Nothing here yet. Add your first measurement above.'}</p>
        ) : (
          <LineChart
            label={BODY_MEASURES[measure]}
            points={points}
            pointName="Measured"
            trend={points.length > 2 ? { name: 'Average of 7 days', values: sevenDayAverage(points) } : undefined}
            goal={measure === 'weight' && body.goal ? bodyForDisplay('weight', body.goal, preference) : null}
            format={(v) => `${formatNumber(v)}${unit === '%' ? '%' : ` ${unit}`}`}
          />
        )}
        {measure === 'weight' && (goal === null ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 text-sm">
            <button type="button" className="min-h-11 font-medium text-brand-primary underline underline-offset-2" onClick={() => setGoal(body.goal ? formatNumber(bodyForDisplay('weight', body.goal, preference)) : '')}>
              {body.goal ? `Change your goal of ${show('weight', body.goal)}` : 'Set a goal'}
            </button>
            {body.goal && <button type="button" className="min-h-11 text-muted-foreground underline underline-offset-2" onClick={() => void saveGoal(null)}>Remove it</button>}
          </div>
        ) : (
          <form
            className="mt-3 flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const number = parseNumber(goal);
              if (number === null) { notify('Enter the weight you want to reach.', 'info'); return; }
              void saveGoal(bodyToStore('weight', number, preference));
            }}
          >
            <div className="w-32">
              <label htmlFor="body-goal" className="mb-1 block text-sm font-medium">Goal ({preference})</label>
              <Input id="body-goal" autoFocus inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} className="h-11 text-base" />
            </div>
            <Button type="submit" className="h-11">Save</Button>
            <Button type="button" variant="outline" className="h-11" onClick={() => setGoal(null)}>Cancel</Button>
          </form>
        ))}
      </section>

      {entries.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-semibold">All measurements</h2>
          <p className="text-sm text-muted-foreground">To correct one, enter it again for the same day.</p>
          <ul className="mt-2 divide-y">
            {entries.slice(0, shown).map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-1">
                <span className="w-28 shrink-0 text-sm text-muted-foreground">{new Date(e.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</span>
                <span className="min-w-0 flex-1 text-sm">{BODY_MEASURES[e.measure]}</span>
                <span className="font-semibold tabular-nums">{show(e.measure, e.value)}</span>
                <button
                  type="button"
                  aria-label={`Delete ${BODY_MEASURES[e.measure].toLowerCase()} of ${e.day}`}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"
                  onClick={async () => {
                    if (!(await confirmAction(`Delete this ${BODY_MEASURES[e.measure].toLowerCase()} entry?`, { confirmLabel: 'Delete' }))) return;
                    const next = await change('DELETE', `/api/health/body?id=${encodeURIComponent(e.id)}`);
                    if (next) setBody(next);
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {entries.length > shown && <Button variant="outline" className="mt-2 h-11 w-full" onClick={() => setShown(shown + 20)}>Show more</Button>}
        </section>
      )}
    </div>
  );
}
