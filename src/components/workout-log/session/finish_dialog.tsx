'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { WeightPreference } from '@/lib/units';
import { totals, type Workout } from '@/lib/workout/plan';
import type { WorkoutStore } from '@/lib/workout/store';
import { stopCountdown } from '@/lib/workout/timer';
import { Choices } from './choices';

const EFFORT = [
  { value: 2, text: 'Easy' }, { value: 5, text: 'Moderate' }, { value: 7, text: 'Hard' }, { value: 9, text: 'Very hard' }, { value: 10, text: 'All out' },
];

export function FinishDialog({ store, workout, preference, onClose }: {
  store: WorkoutStore; workout: Workout; preference: WeightPreference; onClose: () => void;
}) {
  const [title, setTitle] = useState(workout.title ?? '');
  const [effort, setEffort] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [assessments, setAssessments] = useState<{ id: string; primaryGoal: string | null; createdAt: string }[]>([]);
  const [assessmentId, setAssessmentId] = useState('');
  const sum = totals(workout, preference);

  useEffect(() => {
    let open = true;
    fetch('/api/assessments')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => open && setAssessments(data?.assessments ?? []))
      .catch(() => {});
    return () => { open = false; };
  }, []);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Finish this workout?</DialogTitle>
          <DialogDescription>
            {sum.sets === 0
              ? 'No sets are ticked as done yet.'
              : `${sum.sets} ${sum.sets === 1 ? 'set' : 'sets'} of ${sum.exercises} ${sum.exercises === 1 ? 'exercise' : 'exercises'}${sum.volume > 0 ? `, ${sum.volume.toLocaleString('en-GB')} ${preference} in total` : ''}.`}
          </DialogDescription>
        </DialogHeader>
        {sum.unticked > 0 && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {sum.unticked === 1 ? 'One set has numbers but is' : `${sum.unticked} sets have numbers but are`} not ticked. Sets that are not ticked are not saved.
          </p>
        )}
        <div>
          <label htmlFor="finish-title" className="mb-2 block text-sm font-semibold">Name</label>
          <Input id="finish-title" value={title} maxLength={100} placeholder="Push day" onChange={(e) => setTitle(e.target.value)} className="h-11 text-base" />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">How was it?</p>
          <Choices label="How was it?" options={EFFORT} value={effort} onChoose={(e) => setEffort(e)} clearable />
        </div>
        <div>
          <label htmlFor="finish-note" className="mb-2 block text-sm font-semibold">Note</label>
          <Textarea id="finish-note" value={note} rows={2} maxLength={1000} onChange={(e) => setNote(e.target.value)} className="text-base" />
        </div>
        {assessments.length > 0 && (
          <div>
            <label htmlFor="finish-assessment" className="mb-2 block text-sm font-semibold">Assessment it belongs to</label>
            <select id="finish-assessment" value={assessmentId} onChange={(e) => setAssessmentId(e.target.value)} className="h-11 w-full rounded-field border border-input bg-background px-3 text-base">
              <option value="">None</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>{new Date(a.createdAt).toLocaleDateString('en-GB')}{a.primaryGoal ? `, ${a.primaryGoal}` : ''}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="outline" className="h-12 flex-1" onClick={onClose}>Keep training</Button>
          <Button
            className="h-12 flex-1"
            onClick={() => {
              stopCountdown();
              onClose();
              store.finish({ title, effort, note, assessmentId: assessmentId || null });
              window.scrollTo({ top: 0 });
            }}
          >
            Finish workout
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
