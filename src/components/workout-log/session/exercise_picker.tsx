'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/core/utils/common';
import { exerciseImageUrl, hideBrokenImage } from '@/lib/exercise-image';
import { MUSCLES, musclesOf } from '@/lib/workout/muscles';
import { equipmentOf, searchLibrary } from '@/lib/workout/search';
import type { ToDo } from '@/lib/workout/plan';
import type { LibraryExercise } from '@/services/workout/library';

let library: LibraryExercise[] | null = null;
const KEPT = 'massimino_library';

/** From memory, else from the server, else what this device kept from last time. */
export async function getLibrary(): Promise<LibraryExercise[] | null> {
  const answer = await fetch('/api/workout/exercises/library').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (answer?.data?.exercises) {
    library = answer.data.exercises;
    try { localStorage.setItem(KEPT, JSON.stringify(library)); } catch { /* full storage */ }
  }
  if (!library) {
    try { library = JSON.parse(localStorage.getItem(KEPT) ?? 'null'); } catch { /* nothing kept */ }
  }
  return library;
}

const toDo = (e: LibraryExercise): ToDo => ({ exerciseId: e.id, name: e.name, muscles: e.muscles, equipment: e.equipment, image: e.image });
const PAGE = 40;

export function ExercisePicker({ title, single = false, startMuscle = null, onChoose, onClose }: {
  title: string;
  /** Choose one and close, instead of several. */
  single?: boolean;
  startMuscle?: string | null;
  onChoose: (exercises: ToDo[]) => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(library);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState(startMuscle ?? '');
  const [equipment, setEquipment] = useState('');
  const [chosen, setChosen] = useState<LibraryExercise[]>([]);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let open = true;
    void getLibrary().then((found) => {
      if (!open) return;
      setAll(found);
      setFailed(!found);
    });
    return () => { open = false; };
  }, []);

  const found = useMemo(() => searchLibrary(all ?? [], { query, muscle, equipment }), [all, query, muscle, equipment]);
  const kinds = useMemo(() => Array.from(new Set((all ?? []).flatMap((e) => equipmentOf(e.equipment)))).sort(), [all]);
  useEffect(() => setShown(PAGE), [query, muscle, equipment]);

  const typed = query.trim();
  const isNew = typed.length > 1 && all !== null && !all.some((e) => e.name.toLowerCase() === typed.toLowerCase());
  const pick = (e: LibraryExercise) => {
    if (single) onChoose([toDo(e)]);
    else setChosen((now) => (now.some((c) => c.id === e.id) ? now.filter((c) => c.id !== e.id) : [...now, e]));
  };
  const own: LibraryExercise = { id: `name:${typed.slice(0, 100)}`, name: typed.slice(0, 100), muscles: [], equipment: [], image: null, lastDone: null };
  const select = 'h-11 min-w-0 flex-1 rounded-field border border-input bg-background px-2 text-base';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[92dvh] max-w-xl flex-col gap-3 p-4 sm:h-[80dvh] sm:p-6">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">Search the exercise library, or add an exercise of your own.</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercises"
            aria-label="Search exercises"
            type="search"
            className="h-11 pl-9 text-base"
          />
        </div>
        <div className="flex gap-2">
          <select aria-label="Muscle" value={muscle} onChange={(e) => setMuscle(e.target.value)} className={select}>
            <option value="">All muscles</option>
            {MUSCLES.map((m) => <option key={m}>{m}</option>)}
          </select>
          <select aria-label="Equipment" value={equipment} onChange={(e) => setEquipment(e.target.value)} className={select}>
            <option value="">All equipment</option>
            {kinds.map((k) => <option key={k}>{k}</option>)}
          </select>
        </div>

        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          {!all && !failed && <p className="py-8 text-center text-sm text-muted-foreground">Loading exercises…</p>}
          {failed && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              The library could not be loaded. You can still type the name of an exercise and add it.
            </p>
          )}
          <ul>
            {found.slice(0, shown).map((e) => {
              const on = chosen.some((c) => c.id === e.id);
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => pick(e)}
                    aria-pressed={single ? undefined : on}
                    className={cn('flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-accent', on && 'bg-accent')}
                  >
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {e.image && <img src={exerciseImageUrl(e.image)} alt="" loading="lazy" onError={hideBrokenImage} className="h-full w-full object-cover" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-snug">{e.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[musclesOf(e.muscles).slice(0, 3).join(', '), equipmentOf(e.equipment).join(', '), e.lastDone && 'Done before'].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {on && <Check className="h-5 w-5 shrink-0 text-brand-primary" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          {found.length > shown && (
            <Button variant="outline" className="my-2 h-11 w-full" onClick={() => setShown((n) => n + PAGE)}>
              Show more ({found.length - shown})
            </Button>
          )}
          {all && found.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No exercise in the library matches.</p>}
          {(isNew || (failed && typed.length > 1)) && (
            <button
              type="button"
              onClick={() => { pick(own); setQuery(''); }}
              className="mt-1 flex min-h-14 w-full items-center gap-3 rounded-lg border border-dashed border-input px-3 text-left hover:bg-accent"
            >
              <Plus className="h-5 w-5 shrink-0" aria-hidden />
              <span>Add “{own.name}” as your own exercise</span>
            </button>
          )}
        </div>

        {!single && (
          <Button className="h-12 w-full" disabled={chosen.length === 0} onClick={() => onChoose(chosen.map(toDo))}>
            {chosen.length === 0 ? 'Choose exercises' : `Add ${chosen.length === 1 ? chosen[0].name : `${chosen.length} exercises`}`}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
