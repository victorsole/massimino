'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronDown, Dumbbell } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { exerciseImageUrl, hideBrokenImage } from '@/lib/exercise-image';
import { parseSeconds } from '@/lib/workout/numbers';
import type { OverviewWeek } from '@/services/workout/overview';

// Pexels search queries per session for specific programs
const SESSION_PEXELS_QUERIES: Record<string, string[]> = {
  castellers: [
    'castellers human tower catalonia',
    'castellers pinya base tower',
    'castells festival catalonia',
    'human tower castellers team',
    'castellers climbing tower strength',
    'castellers balance acrobatics catalonia',
    'castellers children top tower',
  ],
};

// Keywords in program/session names that map to a Pexels query
const NAME_PEXELS_QUERIES: Record<string, string> = {
  baixos: 'castellers human tower base pinya',
  contrafort: 'castellers human tower support team',
  'primeres mans': 'castellers human tower climbing overhead',
  segons: 'castellers climbing human tower acrobatics',
  'pom de dalt': 'castellers children top human tower',
  castellers: 'castellers human tower catalonia festival',
};

/** The photo search for each session, by its title. Most programmes have none. */
function photoQueries(programId: string, titles: string[]): [string, string][] {
  const own = SESSION_PEXELS_QUERIES[programId];
  if (own) return titles.slice(0, own.length).map((title, i) => [title, own[i]!]);
  return titles.flatMap((title): [string, string][] => {
    const keyword = Object.keys(NAME_PEXELS_QUERIES).find((k) => title.toLowerCase().includes(k));
    return keyword ? [[title, NAME_PEXELS_QUERIES[keyword]!]] : [];
  });
}


type Photo = { src: string; photographer: string };
type Day = OverviewWeek['days'][number];
type Exercise = Day['exercises'][number];

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "3 × 8-12", "3 sets", "30 sec" */
const doseText = (e: Exercise): string =>
  e.sets && e.dose ? `${e.sets} × ${e.dose}` : e.sets ? count(Number(e.sets) || 2, 'set').replace(/^\d+/, String(e.sets)) : e.dose;

function restText(e: Exercise): string | null {
  const seconds = parseSeconds(e.rest);
  if (!seconds) return null;
  return seconds % 60 === 0 && seconds >= 120 ? `${seconds / 60} min rest` : `${seconds} sec rest`;
}

export function ProgramSchedule({ programId, weeks }: { programId: string; weeks: OverviewWeek[] }) {
  // One week and one day open at a time: a programme can have ninety sessions
  const [week, setWeek] = useState<number | null>(0);
  const [day, setDay] = useState<string | null>('0-0');
  const [chosen, setChosen] = useState<Exercise | null>(null);
  const [photos, setPhotos] = useState<Record<string, Photo>>({});

  useEffect(() => {
    const titles = [...new Set(weeks.flatMap((w) => w.days.map((d) => d.title)))];
    let gone = false;
    void Promise.all(
      photoQueries(programId, titles).map(async ([title, query]) => {
        const res = await fetch(`/api/pexels?query=${encodeURIComponent(query)}&per_page=3`).catch(() => null);
        const photo = res?.ok ? (await res.json()).photos?.[0] : null;
        return photo ? [title, { src: photo.src.large || photo.src.medium, photographer: photo.photographer }] : null;
      })
    ).then((found) => {
      if (!gone) setPhotos(Object.fromEntries(found.filter((f) => f !== null)));
    });
    return () => {
      gone = true;
    };
  }, [programId, weeks]);

  if (weeks.length === 0) return null;
  const single = weeks.length === 1;

  return (
    <section className="mb-6 rounded-card bg-card p-4 shadow-sm sm:p-6">
      <h2 className="mb-4 flex items-center gap-2.5 text-base font-bold">
        <CalendarDays className="h-5 w-5 text-brand-primary" aria-hidden />
        The workouts
      </h2>
      <div className="space-y-3">
        {weeks.map((w, i) => (
          <div key={w.label}>
            {single ? (
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{w.label}</h3>
            ) : (
              <h3>
                <button
                  type="button"
                  aria-expanded={week === i}
                  onClick={() => {
                    setWeek(week === i ? null : i);
                    setDay(week === i ? null : `${i}-0`);
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-3 border-b text-left text-sm font-semibold hover:text-brand-primary"
                >
                  {w.label}
                  <span className="flex items-center gap-2 font-normal text-muted-foreground">
                    {count(w.days.length, 'workout')}
                    <ChevronDown className={`h-4 w-4 transition-transform ${week === i ? 'rotate-180' : ''}`} aria-hidden />
                  </span>
                </button>
              </h3>
            )}
            {(single || week === i) && (
              <div className={`space-y-2 ${single ? '' : 'pt-3'}`}>
                {w.note && <p className="pb-1 text-sm text-muted-foreground">{w.note}</p>}
                {w.days.map((d, j) => (
                  <DayCard
                    key={d.day}
                    day={d}
                    photo={photos[d.title]}
                    open={day === `${i}-${j}`}
                    onToggle={() => setDay(day === `${i}-${j}` ? null : `${i}-${j}`)}
                    onChoose={setChosen}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <ExerciseDetails exercise={chosen} onClose={() => setChosen(null)} />
    </section>
  );
}

function DayCard({ day, photo, open, onToggle, onChoose }: {
  day: Day;
  photo?: Photo;
  open: boolean;
  onToggle: () => void;
  onChoose: (exercise: Exercise) => void;
}) {
  const empty = day.exercises.length === 0;
  return (
    <div id={`day-${day.day}`} className="overflow-hidden rounded-field bg-brand-secondary">
      <button
        type="button"
        onClick={onToggle}
        disabled={empty}
        aria-expanded={empty ? undefined : open}
        className={`relative flex w-full items-center gap-3 p-4 text-left ${photo ? 'text-white' : empty ? '' : 'hover:bg-accent'}`}
      >
        {photo && (
          <>
            <img src={photo.src} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-0 bg-gradient-to-r from-brand-primary-dark/90 to-brand-primary/60" />
          </>
        )}
        <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${photo ? 'bg-white text-brand-primary' : 'bg-brand-primary text-white'}`}>
          {day.day}
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="block text-sm font-semibold">{day.title.replace(/^Week [\d-]+\s*[-:]\s*/, '')}</span>
          {day.subtitle && <span className={`block text-xs ${photo ? '' : 'text-muted-foreground'}`}>{day.subtitle}</span>}
          {!open && !empty && (
            <span className={`block truncate text-xs ${photo ? '' : 'text-muted-foreground'}`}>{[...new Set(day.exercises.map((e) => e.name))].join(', ')}</span>
          )}
        </span>
        {!empty && (
          <span className={`relative flex shrink-0 items-center gap-2 text-xs ${photo ? '' : 'text-muted-foreground'}`}>
            {count(day.exercises.length, 'exercise')}
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
          </span>
        )}
      </button>
      {open && !empty && (
        <ul className="px-4 pb-3">
          {day.exercises.map((e, i) => (
            <li key={i} className="border-b last:border-0">
              {e.section && e.section !== day.exercises[i - 1]?.section && (
                <h4 className="pt-3 text-xs font-semibold text-brand-primary">{e.section}</h4>
              )}
              <ExerciseRow exercise={e} onChoose={onChoose} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Picture = ({ image, className }: { image: string | null; className: string }) => (
  <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-field bg-muted ${className}`}>
    <Dumbbell className="h-5 w-5 text-muted-foreground" aria-hidden />
    {image && (
      <img src={exerciseImageUrl(image)} alt="" loading="lazy" onError={hideBrokenImage} className="absolute inset-0 h-full w-full object-cover" />
    )}
  </span>
);

function ExerciseRow({ exercise: e, onChoose }: { exercise: Exercise; onChoose: (exercise: Exercise) => void }) {
  const details = [doseText(e), restText(e), e.tempo && `Tempo ${e.tempo}`].filter(Boolean).join(' · ');
  return (
    <button type="button" onClick={() => onChoose(e)} className="flex w-full items-center gap-3 py-3 text-left">
      <Picture image={e.image} className="h-14 w-14" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {e.superset && (
            <span className="mr-1.5 rounded bg-brand-primary px-1.5 py-0.5 text-xs text-white" title="Done back to back with the others of this letter">
              {e.superset}
            </span>
          )}
          {e.name}
        </span>
        {details && <span className="block text-xs text-muted-foreground">{details}</span>}
        {e.notes && <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{e.notes}</span>}
      </span>
    </button>
  );
}

function ExerciseDetails({ exercise: e, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const facts = e
    ? [['Sets', e.sets], [/\d+\s*(sec|min)/.test(e.dose) ? 'Time' : 'Repetitions', e.dose], ['Rest', restText(e)?.replace(' rest', '')], ['Tempo', e.tempo]].filter(([, value]) => value)
    : [];
  return (
    <Dialog open={e !== null} onOpenChange={(open) => !open && onClose()}>
      {e && (
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{e.name}</DialogTitle>
            <DialogDescription>{e.muscles.length > 0 ? e.muscles.join(', ') : e.section ?? 'As written in the programme'}</DialogDescription>
          </DialogHeader>
          {e.image && <Picture image={e.image} className="aspect-video w-full" />}
          {facts.length > 0 && (
            <dl className="grid grid-cols-2 gap-3">
              {facts.map(([label, value]) => (
                <div key={String(label)} className="rounded-field bg-brand-secondary p-3 text-center">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-bold text-brand-primary">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {e.superset && <p className="text-sm">Do it back to back with the other exercises marked {e.superset}, then rest.</p>}
          {e.notes && <p className="text-sm">{e.notes}</p>}
          {!e.exerciseId.startsWith('name:') && (
            <Link href={`/exercises?exerciseId=${encodeURIComponent(e.exerciseId)}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-primary underline">
              See it in the exercise library
            </Link>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}
