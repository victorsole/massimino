'use client';

import { hideBrokenImage } from '@/lib/exercise-image';

export function ExercisePhoto({ src, alt }: { src: string; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={640} height={480} onError={hideBrokenImage} className="aspect-[4/3] w-full rounded-card border bg-paper object-cover" />
  );
}
