'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { notify } from '@/lib/notify';
import { isDeviceOn, pushSupport, turnDeviceOff, turnDeviceOn, type PushSupport } from '@/lib/push_device';
import type { Reminder } from '@/lib/reminder_time';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const HOW: Record<Exclude<PushSupport, 'ready'>, string> = {
  install: 'On an iPhone or iPad, first add Massimino to your home screen: tap Share, then Add to Home Screen. Open it from there and come back to this page.',
  blocked: 'Your browser blocks notifications from Massimino. Allow them in the settings of your browser, then come back.',
  none: 'This browser cannot show notifications. You still find everything in the bell.',
};

/** Notifications on this device, and the days and the time to be reminded to train. */
export function NotificationSettings({ userId }: { userId: string }) {
  return (
    <div className="space-y-6">
      <ThisDevice userId={userId} />
      <TrainingReminder />
    </div>
  );
}

function ThisDevice({ userId }: { userId: string }) {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void isDeviceOn(userId).then((active) => {
      setOn(active);
      setSupport(pushSupport());
    });
  }, [userId]);

  const change = async () => {
    setBusy(true);
    try {
      if (on) {
        await turnDeviceOff();
        setOn(false);
        return;
      }
      const result = await turnDeviceOn(userId);
      setOn(result === 'on');
      setSupport(pushSupport());
      if (result === 'failed') notify('Notifications could not be turned on. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="this-device">
      <h4 id="this-device" className="text-sm font-medium text-gray-900">Notifications on this device</h4>
      <p className="mt-1 text-sm text-gray-600">
        {support && support !== 'ready' ? HOW[support] : 'Messages, news from your coach and your training reminder, also when Massimino is closed.'}
      </p>
      {support === 'ready' && (
        <Button variant={on ? 'outline' : 'default'} className="mt-3 min-h-11" disabled={busy} onClick={change}>
          {on ? 'Turn off on this device' : 'Turn on'}
        </Button>
      )}
    </section>
  );
}

function TrainingReminder() {
  const [loaded, setLoaded] = useState<'loading' | 'yes' | 'failed'>('loading');
  const [saved, setSaved] = useState<Reminder | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [time, setTime] = useState('18:00');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/notifications/reminder')
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const { reminder } = (await res.json()).data as { reminder: Reminder | null };
        setSaved(reminder);
        if (reminder) {
          setDays(reminder.days);
          setTime(reminder.time);
        }
        setLoaded('yes');
      })
      .catch(() => setLoaded('failed'));
  }, []);

  const save = async (wanted: number[]) => {
    setBusy(true);
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch('/api/notifications/reminder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days: wanted, time, timeZone }),
      });
      if (!res.ok) throw new Error();
      const { reminder } = (await res.json()).data as { reminder: Reminder | null };
      setSaved(reminder);
      setDays(wanted);
      notify(reminder ? 'Reminder saved.' : 'Reminder removed.', 'success');
    } catch {
      notify('Your reminder could not be saved. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const changed = saved ? saved.time !== time || saved.days.join() !== days.join() : days.length > 0;

  return (
    <section aria-labelledby="training-reminder">
      <h4 id="training-reminder" className="text-sm font-medium text-gray-900">Training reminder</h4>
      <p className="mt-1 text-sm text-gray-600">
        Choose your training days and a time. It comes within half an hour of that time, and not on a day you already trained.
      </p>
      {loaded === 'loading' && <p className="mt-3 text-sm text-gray-600" role="status">Loading...</p>}
      {loaded === 'failed' && <p className="mt-3 text-sm text-red-700" role="alert">We could not load your reminder. Reload the page to try again.</p>}
      {loaded === 'yes' && (
        <>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Training days">
            {DAYS.map((name, i) => {
              const day = i + 1;
              const chosen = days.includes(day);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={chosen}
                  aria-label={name}
                  onClick={() => setDays(chosen ? days.filter((d) => d !== day) : [...days, day].sort())}
                  className={`h-11 min-w-11 rounded-full border px-3 text-sm font-medium ${
                    chosen ? 'border-brand-primary bg-brand-primary text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-sm text-gray-700">
              <span className="mb-1 block">Time</span>
              <input
                type="time"
                required
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className="h-11 rounded-md border border-gray-300 bg-white px-3 text-base text-gray-900"
              />
            </label>
            <Button className="min-h-11" disabled={busy || !changed || !time || days.length === 0} onClick={() => void save(days)}>
              Save reminder
            </Button>
            {saved && (
              <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void save([])}>
                Remove
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
