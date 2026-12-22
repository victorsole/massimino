'use client';

import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { WeightPreference } from '@/lib/units';
import { formatNumber, parseNumber } from '@/lib/workout/numbers';
import { describePlates, PLATES, platesFor } from '@/lib/workout/plates';
import { Choices } from './choices';

/** Heavier plates are drawn taller. */
const height = (plate: number, heaviest: number) => `${Math.round(30 + 70 * Math.sqrt(plate / heaviest))}%`;

export function PlatesDialog({ weight, preference, onClose }: { weight: string; preference: WeightPreference; onClose: () => void }) {
  const kit = PLATES[preference];
  const [total, setTotal] = useState(weight);
  const [bar, setBar] = useState<number>(kit.bar);
  const wanted = parseNumber(total);
  const { side, missing } = platesFor(wanted ?? 0, bar, kit.plates);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plates on the bar</DialogTitle>
          <DialogDescription>What to put on each side.</DialogDescription>
        </DialogHeader>
        <div>
          <label htmlFor="plates-total" className="mb-2 block text-sm font-semibold">Total weight ({preference})</label>
          <Input id="plates-total" value={total} inputMode="decimal" autoComplete="off" onChange={(e) => setTotal(e.target.value)} className="h-11 text-base" />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Bar</p>
          <Choices label="Weight of the bar" options={kit.bars.map((b) => ({ value: b as number, text: `${b} ${preference}` }))} value={bar} onChoose={(b) => b && setBar(b)} />
        </div>
        <div className="rounded-xl bg-muted p-4" aria-live="polite">
          {side.length > 0 && (
            <div className="mb-3 flex h-24 items-center gap-1" aria-hidden>
              <span className="h-2 w-10 rounded-l bg-gray-400" />
              {side.map((plate, i) => (
                <span key={i} className="flex w-9 items-center justify-center rounded bg-brand-primary text-xs font-semibold text-white" style={{ height: height(plate, kit.plates[0]) }}>
                  {plate}
                </span>
              ))}
              <span className="h-2 flex-1 rounded-r bg-gray-400" />
            </div>
          )}
          <p className="font-semibold">
            {wanted === null ? 'Enter the total weight.'
              : wanted < bar ? 'That is less than the bar itself.'
              : side.length === 0 ? 'Just the bar.'
              : `Each side: ${describePlates(side)}`}
          </p>
          {wanted !== null && wanted >= bar && missing > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              {formatNumber(missing, 2)} {preference} short: these plates make {formatNumber(wanted - missing, 2)} {preference}.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
