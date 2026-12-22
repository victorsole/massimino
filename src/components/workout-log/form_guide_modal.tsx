'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { AddMediaModal } from '@/components/training/session-view/add-media-modal';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ExerciseGuide } from './exercise_guide';

/** "How to do it", from the menu of an exercise in the workout log. */
export function FormGuideModal({ exerciseId, exerciseName, isOpen, onClose }: { exerciseId: string; exerciseName: string; isOpen: boolean; onClose: () => void }) {
  const [adding, setAdding] = useState(false);
  const [version, setVersion] = useState(0);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="pr-6">{exerciseName}</DialogTitle>
          <DialogDescription className="sr-only">How to do this exercise</DialogDescription>
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <ExerciseGuide key={version} exerciseId={exerciseId} />
          <Button variant="ghost" className="mt-2 h-11 w-full" onClick={() => setAdding(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden />Add a picture or a film
          </Button>
        </div>
      </DialogContent>
      <AddMediaModal open={adding} onClose={() => setAdding(false)} exerciseId={exerciseId} onMediaAdded={() => setVersion((v) => v + 1)} />
    </Dialog>
  );
}
