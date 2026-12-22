'use client';

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/core/utils/common';
import type { Guide } from '@/lib/workout/guide';

const heading = 'text-sm font-semibold';

function Points({ title, points }: { title: string; points: string[] }) {
  if (points.length === 0) return null;
  return (
    <div>
      <h4 className={heading}>{title}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{points.map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
}

/** How to do an exercise: pictures or a film, the steps, and what to watch out for. */
export function ExerciseGuide({ exerciseId, className }: { exerciseId: string; className?: string }) {
  const [guide, setGuide] = useState<Guide | 'loading' | 'failed'>('loading');
  const [gone, setGone] = useState<string[]>([]);

  useEffect(() => {
    let left = false;
    setGuide('loading');
    fetch(`/api/workout/exercises/${encodeURIComponent(exerciseId)}/guide`)
      .then((res) => res.json())
      .then((body) => !left && setGuide(body.success ? body.data : 'failed'))
      .catch(() => !left && setGuide('failed'));
    return () => { left = true; };
  }, [exerciseId]);

  if (guide === 'loading') return <p className={cn('py-8 text-center text-sm text-muted-foreground', className)}>Loading…</p>;
  if (guide === 'failed') {
    return <p className={cn('py-8 text-center text-sm text-muted-foreground', className)}>The guide could not be loaded. It needs a connection.</p>;
  }
  // Some addresses of the library no longer exist: those pictures are left out
  const pictures = guide.pictures.filter((url) => !gone.includes(url)).slice(0, 4);
  const empty = pictures.length + guide.films.length + guide.links.length + guide.steps.length + guide.tips.length === 0;

  return (
    <div className={cn('space-y-4', className)}>
      {guide.films.slice(0, 1).map((url) => (
        <video key={url} src={url} controls playsInline preload="metadata" className="max-h-80 w-full rounded-xl bg-black" aria-label={`Film of ${guide.name}`} />
      ))}
      {pictures.length > 0 && (
        <div className={cn('grid gap-2', pictures.length > 1 && 'grid-cols-2')}>
          {pictures.map((url, i) => (
            <img
              key={url}
              src={url}
              alt={pictures.length > 1 ? `${guide.name}, picture ${i + 1}` : guide.name}
              onError={() => setGone((now) => [...now, url])}
              className="max-h-72 w-full rounded-xl bg-white object-contain"
            />
          ))}
        </div>
      )}
      {guide.steps.length > 0 && (
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed marker:font-semibold">
          {guide.steps.map((step, i) => <li key={i}>{step}</li>)}
        </ol>
      )}
      <Points title="Tips" points={guide.tips} />
      <Points title="Common mistakes" points={guide.mistakes} />
      {guide.safety && (
        <div>
          <h4 className={heading}>Safety</h4>
          <p className="mt-1 whitespace-pre-line text-sm">{guide.safety}</p>
        </div>
      )}
      {guide.links.map((link) => (
        <a
          key={link.id}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void fetch(`/api/workout/exercises/media/${encodeURIComponent(link.id)}/view`, { method: 'POST', keepalive: true }).catch(() => {})}
          className="flex min-h-11 items-center gap-2 text-sm font-medium text-brand-primary underline"
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />{link.title}
        </a>
      ))}
      {empty && <p className="py-4 text-center text-sm text-muted-foreground">There is no guide for this exercise yet.</p>}
    </div>
  );
}
