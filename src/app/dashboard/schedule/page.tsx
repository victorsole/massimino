'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import type { MeetingView } from '@/services/meetings/types';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';

interface ProgramSubscription {
  id: string;
  currentWeek: number;
  program_templates: {
    name: string;
    description?: string;
    category?: string;
    duration: string;
  };
}

/** YYYY-MM-DD in the reader's own time zone */
const dayId = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const categoryBorderColours: Record<string, string> = {
  Strength: 'border-brand-primary',
  Cardio: 'border-[#E855A0]',
  Flexibility: 'border-[#22D3EE]',
  Hypertrophy: 'border-[#E8C547]',
};

export default function SchedulePage() {
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [workouts, setWorkouts] = useState<Record<string, string[]>>({});
  const [meetings, setMeetings] = useState<MeetingView[]>([]);
  const [selectedDay, setSelectedDay] = useState(() => dayId(new Date()));
  const [programs, setPrograms] = useState<ProgramSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const monthId = dayId(currentMonth).slice(0, 7);
  useEffect(() => {
    let current = true;
    setFailed(false);
    fetch(`/api/schedule?month=${monthId}`)
      .then((res) => res.json())
      .then((body) => {
        if (!body.success) throw new Error();
        if (!current) return;
        setWorkouts(body.data.workouts);
        setMeetings(body.data.meetings);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [monthId]);

  useEffect(() => {
    fetch('/api/workout/programs?subscriptions=true')
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => setPrograms(Array.isArray(data) ? data : []))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  // Meetings are moments, shown on the reader's own day; workouts are plain days
  const meetingsOn = (day: string) => meetings.filter((m) => dayId(new Date(m.startsAt)) === day);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  // Monday-first calendar: getDay() returns 0=Sun, we want 0=Mon
  const firstDayRaw = new Date(year, month, 1).getDay();
  const firstDay = firstDayRaw === 0 ? 6 : firstDayRaw - 1; // Mon=0..Sun=6
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getMonth() === month && today.getFullYear() === year;

  const cells: { day: number; current: boolean }[] = [];
  for (let i = firstDay - 1; i >= 0; i--) {
    cells.push({ day: prevMonthDays - i, current: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, current: true });
  }
  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({ day: d, current: false });
  }

  function prevMonthNav() {
    setCurrentMonth(new Date(year, month - 1, 1));
  }

  function nextMonthNav() {
    setCurrentMonth(new Date(year, month + 1, 1));
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 font-display">Schedule</h1>
        <p className="text-sm text-gray-500 mt-1">Your workouts and meetings, day by day.</p>
      </div>

      {failed && (
        <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-4 py-3">
          We could not load everything. Please reload the page.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        {/* Calendar */}
        <div className="bg-white rounded-2xl shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={prevMonthNav}
                aria-label="Previous month"
                className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-brand-primary hover:text-white transition-colors text-gray-500"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h3 className="text-lg font-semibold text-gray-900">
                {currentMonth.toLocaleString('en-GB', { month: 'long', year: 'numeric' })}
              </h3>
              <button
                onClick={nextMonthNav}
                aria-label="Next month"
                className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center hover:bg-brand-primary hover:text-white transition-colors text-gray-500"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {dayNames.map((d) => (
              <div key={d} className="text-center text-xs font-medium text-muted-foreground py-2">
                {d}
              </div>
            ))}
            {cells.map((cell, i) => {
              const isToday = isCurrentMonth && cell.current && cell.day === today.getDate();
              if (!cell.current) {
                return (
                  <div key={i} aria-hidden="true" className="aspect-square flex items-center justify-center text-sm text-gray-300">
                    {cell.day}
                  </div>
                );
              }
              const day = dayId(new Date(year, month, cell.day));
              const trained = Boolean(workouts[day]);
              const meets = meetingsOn(day).length > 0;
              const label = new Date(year, month, cell.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  aria-pressed={selectedDay === day}
                  aria-label={`${label}${trained ? ', workout' : ''}${meets ? ', meeting' : ''}`}
                  className={`aspect-square flex items-center justify-center text-sm rounded-lg relative transition-colors
                    ${isToday ? 'bg-brand-primary text-white font-semibold' : 'text-gray-700 hover:bg-gray-100'}
                    ${selectedDay === day ? 'ring-2 ring-brand-primary ring-offset-1' : ''}`}
                >
                  {cell.day}
                  <span className="absolute bottom-1 flex gap-1">
                    {trained && <span className={`w-1.5 h-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-green-600'}`} />}
                    {meets && <span className={`w-1.5 h-1.5 rounded-full ${isToday ? 'bg-white' : 'bg-amber-500'}`} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex gap-4 mt-3 text-xs text-gray-600">
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-green-600" /> Workout</span>
            <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Meeting</span>
          </div>

          <DayDetails day={selectedDay} exercises={workouts[selectedDay] ?? []} meetings={meetingsOn(selectedDay)} />
        </div>

        {/* Programmes sidebar */}
        <div className="flex flex-col gap-3">
          <h3 className="text-base font-semibold text-gray-900">Active Programmes</h3>
          {loading ? (
            [1, 2].map((i) => (
              <div key={i} className="bg-white rounded-xl shadow-sm p-4 border-l-[3px] border-l-gray-200 animate-pulse">
                <div className="h-3 bg-gray-100 rounded w-1/2 mb-2" />
                <div className="h-4 bg-gray-100 rounded w-3/4 mb-1" />
                <div className="h-3 bg-gray-100 rounded w-1/3" />
              </div>
            ))
          ) : programs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center bg-white rounded-xl shadow-sm">
              <CalendarDays className="w-8 h-8 text-gray-300 mb-2" />
              <p className="text-sm text-gray-500">No active programmes</p>
              <a
                href="/workout-log?tab=programs"
                className="mt-2 text-xs font-medium text-brand-primary hover:opacity-80 transition-opacity"
              >
                Browse programmes &rarr;
              </a>
            </div>
          ) : (
            programs.map((p) => {
              const borderColour = categoryBorderColours[p.program_templates.category ?? ''] || 'border-brand-primary';
              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-xl shadow-sm border border-gray-100 p-4 border-l-[3px] ${borderColour}`}
                >
                  <p className="text-xs text-muted-foreground mb-1">
                    Week {p.currentWeek} · {p.program_templates.duration}
                  </p>
                  <p className="font-medium text-gray-900 mb-0.5">{p.program_templates.name}</p>
                  {p.program_templates.description && (
                    <p className="text-sm text-gray-500 line-clamp-2">{p.program_templates.description}</p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function DayDetails({ day, exercises, meetings }: { day: string; exercises: string[]; meetings: MeetingView[] }) {
  const title = new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="mt-4 pt-4 border-t border-gray-100 space-y-2 text-sm text-gray-700" aria-live="polite">
      <h4 className="font-semibold text-gray-900">{title}</h4>
      {meetings.map((meeting) => (
        <p key={meeting.id}>
          {new Date(meeting.startsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{' '}
          <Link href="/meetings" className="font-medium text-brand-primary underline underline-offset-2">{meeting.title}</Link>
          {meeting.myReply === 'pending' && ' (waiting for your answer)'}
        </p>
      ))}
      {exercises.length > 0 && <p>Trained: {exercises.join(', ')}</p>}
      {meetings.length === 0 && exercises.length === 0 && <p className="text-gray-600">Nothing on this day.</p>}
    </div>
  );
}
