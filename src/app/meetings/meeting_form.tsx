'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { InviteOptions, MeetingView } from '@/services/meetings/types';

const LENGTHS = [15, 30, 45, 60, 90, 120];
const SELECT = 'w-full h-10 rounded-md border border-input bg-white px-3 text-sm text-gray-900';

const pad = (n: number) => String(n).padStart(2, '0');
const dateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The next full hour. */
function defaultStart(): Date {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d;
}

export function MeetingForm({
  meeting, withPerson, onClose, onSaved,
}: {
  meeting?: MeetingView | undefined;
  withPerson: string | null;
  onClose: () => void;
  onSaved: (meeting: MeetingView) => void;
}) {
  const start = meeting ? new Date(meeting.startsAt) : defaultStart();
  const [title, setTitle] = useState(meeting?.title ?? '');
  const [date, setDate] = useState(dateInput(start));
  const [time, setTime] = useState(`${pad(start.getHours())}:${pad(start.getMinutes())}`);
  const [minutes, setMinutes] = useState(meeting?.minutes ?? 60);
  const [online, setOnline] = useState(meeting?.online ?? true);
  const [link, setLink] = useState(meeting?.link ?? '');
  const [place, setPlace] = useState(meeting?.place ?? '');
  const [notes, setNotes] = useState(meeting?.notes ?? '');
  const [options, setOptions] = useState<InviteOptions | null>(null);
  const [guestIds, setGuestIds] = useState<string[]>([]);
  const [teamId, setTeamId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    if (meeting) return;
    fetch(`/api/meetings/people${withPerson ? `?with=${encodeURIComponent(withPerson)}` : ''}`)
      .then((res) => res.json())
      .then((body) => {
        if (!body.success) throw new Error();
        setOptions(body.data);
        if (withPerson && body.data.people.some((p: { id: string }) => p.id === withPerson)) setGuestIds([withPerson]);
        else if (withPerson) setError('This person does not accept invitations from you yet.');
      })
      .catch(() => setError('We could not load the people you can invite. Please close this and try again.'));
  }, [meeting, withPerson]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch(meeting ? `/api/meetings/${meeting.id}` : '/api/meetings', {
        method: meeting ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, notes, minutes, online, link, place, timeZone,
          startsAt: new Date(`${date}T${time}`).toISOString(),
          ...(!meeting && { guestIds, teamId: teamId || null }),
        }),
      });
      const body = await res.json();
      if (!body.success) throw new Error(body.error?.message);
      onSaved(body.data);
    } catch (e) {
      setError(e instanceof RangeError ? 'Please choose a date and time.' : (e as Error).message || 'Something went wrong. Please try again.');
      setSaving(false);
    }
  }

  const nobody = options && options.people.length === 0 && options.teams.length === 0;
  const lengths = LENGTHS.includes(minutes) ? LENGTHS : [...LENGTHS, minutes].sort((a, b) => a - b);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{meeting ? 'Edit meeting' : 'New meeting'}</DialogTitle>
          <DialogDescription>
            {meeting ? 'If you change the time, everyone is asked to answer again.' : 'Everyone you invite gets a notification and an email.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="meeting-title">Title</Label>
            <Input id="meeting-title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Technique check-in" />
          </div>

          {!meeting && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium mb-1.5">Who to invite</legend>
              {!options && !error && <p className="text-sm text-gray-600">Loading people...</p>}
              {nobody && (
                <p className="text-sm text-gray-700 bg-gray-100 rounded-lg p-3">
                  You can invite your coach, your athletes, your team and people you have written with. Send someone a message first.
                </p>
              )}
              {options && options.teams.length > 0 && (
                <select aria-label="Invite a team" className={SELECT} value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                  <option value="">No team</option>
                  {options.teams.map((team) => (
                    <option key={team.id} value={team.id}>{team.name} ({team.members} {team.members === 1 ? 'member' : 'members'})</option>
                  ))}
                </select>
              )}
              {options && options.people.length > 0 && (
                <ul className="max-h-44 overflow-y-auto rounded-md border border-input divide-y divide-gray-100">
                  {options.people.map((person) => (
                    <li key={person.id}>
                      <label className="flex items-center gap-3 px-3 py-2.5 text-sm cursor-pointer hover:bg-gray-50">
                        <Checkbox
                          checked={guestIds.includes(person.id)}
                          onCheckedChange={(checked) =>
                            setGuestIds((ids) => (checked === true ? [...ids, person.id] : ids.filter((id) => id !== person.id)))
                          }
                        />
                        <span className="min-w-0 truncate text-gray-900">{person.name}</span>
                        <span className="ml-auto flex-shrink-0 text-xs text-gray-600">{person.relation}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </fieldset>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="meeting-date">Date</Label>
              <Input id="meeting-date" type="date" required min={dateInput(new Date())} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="meeting-time">Start</Label>
              <Input id="meeting-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="meeting-length">Length</Label>
              <select id="meeting-length" className={SELECT} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                {lengths.map((n) => <option key={n} value={n}>{n} minutes</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs text-gray-600">Times are in {timeZone.replace(/_/g, ' ')} time. Others see them in their own.</p>

          <fieldset>
            <legend className="text-sm font-medium mb-1.5">Where</legend>
            <div className="flex gap-6 text-sm text-gray-900">
              <label className="flex items-center gap-2"><input type="radio" className="accent-brand-primary" name="where" checked={online} onChange={() => setOnline(true)} /> Online</label>
              <label className="flex items-center gap-2"><input type="radio" className="accent-brand-primary" name="where" checked={!online} onChange={() => setOnline(false)} /> In person</label>
            </div>
          </fieldset>
          {online ? (
            <div className="space-y-1.5">
              <Label htmlFor="meeting-link">Video link</Label>
              <Input id="meeting-link" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/..." />
              <p className="text-xs text-gray-600">From Google Meet, Zoom, Teams or similar. You can add it later. Only people who join see it.</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="meeting-place">Place</Label>
              <Input id="meeting-place" required maxLength={200} value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Gym and address" />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="meeting-notes">Notes (optional)</Label>
            <Textarea id="meeting-notes" maxLength={1000} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Close</Button>
            <Button type="submit" disabled={saving || (!meeting && guestIds.length === 0 && !teamId)}>
              {saving ? 'Saving...' : meeting ? 'Save changes' : 'Send invitations'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
