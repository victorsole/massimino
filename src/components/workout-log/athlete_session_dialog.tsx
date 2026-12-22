'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { notify } from '@/lib/notify';
import { save } from '@/lib/save';
import { localDay } from '@/lib/workout/store';

interface Client {
  id: string;
  name: string | null;
  email?: string;
  type: 'client' | 'invitation';
}

/** For coaches: start a workout on behalf of one of their athletes. */
export function AthleteSessionDialog({ onClose }: { onClose: () => void }) {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [athlete, setAthlete] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let open = true;
    fetch('/api/workout/sessions?action=clients')
      .then((r) => (r.ok ? r.json() : null))
      // Somebody who has not accepted the invitation has no log yet
      .then((data) => open && setClients((data?.clients ?? []).filter((c: Client) => c.type === 'client')))
      .catch(() => open && setClients([]));
    return () => { open = false; };
  }, []);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start a session for an athlete</DialogTitle>
          <DialogDescription>It opens in their workout log.</DialogDescription>
        </DialogHeader>
        {clients?.length === 0 ? (
          <p>You have no athletes yet. Invite them from My Athletes.</p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const now = new Date();
              setBusy(true);
              const started = await save('/api/workout/sessions', 'POST', {
                userId: athlete,
                title: title.trim() || undefined,
                date: localDay(now),
                startTime: now.toTimeString().slice(0, 5),
                timezoneOffset: now.getTimezoneOffset(),
              });
              setBusy(false);
              if (!started) return;
              notify('Session started for your athlete.', 'success');
              onClose();
            }}
          >
            <div>
              <label htmlFor="for-athlete" className="mb-2 block text-sm font-semibold">Athlete</label>
              <select id="for-athlete" required value={athlete} onChange={(e) => setAthlete(e.target.value)} className="h-11 w-full rounded-field border border-input bg-background px-3 text-base">
                <option value="">{clients ? 'Choose an athlete' : 'Loading…'}</option>
                {clients?.map((c) => <option key={c.id} value={c.id}>{c.name || c.email}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="for-title" className="mb-2 block text-sm font-semibold">Name (optional)</label>
              <Input id="for-title" value={title} maxLength={100} placeholder="Upper body strength" onChange={(e) => setTitle(e.target.value)} className="h-11 text-base" />
            </div>
            <Button type="submit" className="h-11 w-full" disabled={!athlete || busy}>{busy ? 'Starting…' : 'Start session'}</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
