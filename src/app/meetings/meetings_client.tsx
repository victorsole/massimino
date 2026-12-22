'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Clock, Download, MapPin, Plus, Users, Video } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmAction, notify } from '@/lib/notify';
import type { MeetingReply, MeetingView } from '@/services/meetings/types';
import { MeetingForm } from './meeting_form';

const REPLY_LABELS: Record<MeetingReply, string> = { joined: 'Joining', declined: 'Not joining', pending: 'No answer yet' };

const endOf = (m: MeetingView) => new Date(m.startsAt).getTime() + m.minutes * 60_000;

/** Another meeting this person is going to at the same time. */
function clashOf(meeting: MeetingView, all: MeetingView[]): MeetingView | undefined {
  const start = new Date(meeting.startsAt).getTime();
  return all.find(
    (other) =>
      other.id !== meeting.id &&
      !other.cancelled &&
      (other.isHost || other.myReply === 'joined') &&
      new Date(other.startsAt).getTime() < endOf(meeting) &&
      endOf(other) > start
  );
}

function whenLabel(meeting: MeetingView): string {
  const start = new Date(meeting.startsAt);
  const time = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = start.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return `${day}, ${time(start)} to ${time(new Date(endOf(meeting)))}`;
}

export function MeetingsClient({ withPerson }: { withPerson: string | null }) {
  const [meetings, setMeetings] = useState<MeetingView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [form, setForm] = useState<{ meeting?: MeetingView } | null>(withPerson ? {} : null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch('/api/meetings');
      const body = await res.json();
      if (!body.success) throw new Error(body.error?.message);
      setMeetings(body.data);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const replace = (changed: MeetingView) =>
    setMeetings((all) =>
      [...(all ?? []).filter((m) => m.id !== changed.id), changed].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    );

  async function send(meeting: MeetingView, path: string, init: RequestInit, done: string) {
    setBusyId(meeting.id);
    try {
      const res = await fetch(`/api/meetings/${meeting.id}${path}`, init);
      const body = await res.json();
      if (!body.success) throw new Error(body.error?.message);
      replace(body.data);
      notify(done, 'success');
    } catch (error) {
      notify((error as Error).message || 'Something went wrong. Please try again.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const reply = (meeting: MeetingView, joining: boolean) =>
    send(
      meeting,
      '/reply',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ joining }) },
      joining ? 'You are joining this meeting.' : 'The host knows you cannot join.'
    );

  async function cancel(meeting: MeetingView) {
    if (await confirmAction(`Cancel "${meeting.title}"? Everyone invited will be told.`)) {
      await send(meeting, '', { method: 'DELETE' }, 'Meeting cancelled.');
    }
  }

  const now = Date.now();
  const all = meetings ?? [];
  const isOver = (m: MeetingView) => m.cancelled || endOf(m) < now;
  const waiting = all.filter((m) => !isOver(m) && m.myReply === 'pending');
  const upcoming = all.filter((m) => !isOver(m) && m.myReply !== 'pending');
  const past = all.filter(isOver).reverse();

  const card = (meeting: MeetingView) => (
    <MeetingCard
      key={meeting.id}
      meeting={meeting}
      over={isOver(meeting)}
      clash={isOver(meeting) || meeting.myReply === 'declined' ? undefined : clashOf(meeting, all)}
      busy={busyId === meeting.id}
      onReply={reply}
      onEdit={() => setForm({ meeting })}
      onCancel={() => cancel(meeting)}
    />
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Meetings</h1>
          <p className="text-sm text-gray-600 mt-1">Training sessions, check-ins and calls with your coach, athletes or team.</p>
        </div>
        <Button onClick={() => setForm({})}>
          <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
          New meeting
        </Button>
      </div>

      {failed ? (
        <div className="bg-white rounded-2xl shadow-sm p-8 text-center">
          <p className="text-gray-700 mb-4">We could not load your meetings.</p>
          <Button variant="outline" onClick={load}>Try again</Button>
        </div>
      ) : meetings === null ? (
        <div className="space-y-3" aria-label="Loading meetings">
          {[1, 2].map((i) => <div key={i} className="h-32 bg-white rounded-2xl shadow-sm animate-pulse" />)}
        </div>
      ) : (
        <>
          {waiting.length > 0 && <Section title="Waiting for your answer">{waiting.map(card)}</Section>}
          <Section title="Upcoming">
            {upcoming.length > 0 ? (
              upcoming.map(card)
            ) : (
              <div className="bg-white rounded-2xl shadow-sm p-8 text-center">
                <CalendarPlus className="h-8 w-8 text-gray-500 mx-auto mb-3" aria-hidden="true" />
                <p className="text-gray-700">Nothing planned yet.</p>
                <p className="text-sm text-gray-600 mt-1">Plan a meeting and Massimino invites the others for you.</p>
              </div>
            )}
          </Section>
          {past.length > 0 && <Section title="Past and cancelled">{past.map(card)}</Section>}
        </>
      )}

      {form && (
        <MeetingForm
          meeting={form.meeting}
          withPerson={withPerson}
          onClose={() => setForm(null)}
          onSaved={(saved) => {
            replace(saved);
            setForm(null);
            notify(form.meeting ? 'Meeting updated. Everyone invited has been told.' : 'Meeting planned. The invitations are sent.', 'success');
          }}
        />
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function MeetingCard({
  meeting, over, clash, busy, onReply, onEdit, onCancel,
}: {
  meeting: MeetingView;
  over: boolean;
  clash?: MeetingView | undefined;
  busy: boolean;
  onReply: (meeting: MeetingView, joining: boolean) => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const { isHost, myReply } = meeting;
  return (
    <article className="bg-white rounded-2xl shadow-sm p-5 space-y-3" aria-label={meeting.title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className={`font-semibold text-gray-900 break-words min-w-0 ${meeting.cancelled ? 'line-through' : ''}`}>{meeting.title}</h3>
        <Badge variant="secondary">
          {meeting.cancelled ? 'Cancelled' : isHost ? 'You are hosting' : REPLY_LABELS[myReply!]}
        </Badge>
      </div>

      <ul className="text-sm text-gray-700 space-y-1.5">
        <Fact icon={Clock}>{whenLabel(meeting)}</Fact>
        {meeting.online ? (
          <Fact icon={Video}>
            Online
            {!over && !meeting.link && (
              <span className="text-gray-600">
                {isHost || myReply === 'joined' ? '. No link yet' : '. You will see the link once you join'}
              </span>
            )}
          </Fact>
        ) : (
          <Fact icon={MapPin}>{meeting.place}</Fact>
        )}
        <Fact icon={Users}>
          {isHost ? '' : `Hosted by ${meeting.host.name}. `}
          {meeting.joinedCount} of {meeting.invitedCount} joining
        </Fact>
      </ul>

      {meeting.notes && <p className="text-sm text-gray-700 whitespace-pre-line break-words">{meeting.notes}</p>}

      {meeting.guests && (
        <ul className="flex flex-wrap gap-2">
          {meeting.guests.map((guest) => (
            <li key={guest.id} className="text-xs text-gray-700 bg-gray-100 rounded-full px-3 py-1">
              {guest.name}: {REPLY_LABELS[guest.reply].toLowerCase()}
            </li>
          ))}
        </ul>
      )}

      {clash && (
        <p className="text-sm text-amber-800 bg-amber-50 rounded-lg px-3 py-2">You also have &ldquo;{clash.title}&rdquo; at this time.</p>
      )}

      {!over && (
        <div className="flex flex-wrap gap-2 pt-1">
          {meeting.link && (
            <Button asChild size="sm">
              <a href={meeting.link} target="_blank" rel="noopener noreferrer">
                <Video className="h-4 w-4 mr-2" aria-hidden="true" />
                Open video call
              </a>
            </Button>
          )}
          {!isHost && myReply !== 'joined' && (
            <Button size="sm" disabled={busy} onClick={() => onReply(meeting, true)}>Join</Button>
          )}
          {!isHost && myReply !== 'declined' && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onReply(meeting, false)}>I cannot join</Button>
          )}
          {(isHost || myReply === 'joined') && (
            <Button asChild size="sm" variant="outline">
              <a href={`/api/meetings/${meeting.id}/calendar`} download>
                <Download className="h-4 w-4 mr-2" aria-hidden="true" />
                Add to calendar
              </a>
            </Button>
          )}
          {isHost && (
            <>
              <Button size="sm" variant="outline" disabled={busy} onClick={onEdit}>Edit</Button>
              <Button size="sm" variant="ghost" className="text-red-700" disabled={busy} onClick={onCancel}>Cancel meeting</Button>
            </>
          )}
        </div>
      )}
    </article>
  );
}

function Fact({ icon: Icon, children }: { icon: typeof Clock; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Icon className="h-4 w-4 mt-0.5 flex-shrink-0 text-gray-500" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}
