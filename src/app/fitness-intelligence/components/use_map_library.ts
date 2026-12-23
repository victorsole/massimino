'use client';

import { useEffect, useState, type RefObject } from 'react';
import type maplibregl from 'maplibre-gl';

type MapLibrary = typeof maplibregl;

/** False on a device without WebGL. The maps need it: without this check their error takes the whole page away. */
function canDraw(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}

/**
 * The map library is heavy, so it is fetched when the map comes into sight,
 * or a little before that once the visitor has begun to move.
 */
export function useMapLibrary(container: RefObject<HTMLElement | null>): { library: MapLibrary | null; failed: boolean } {
  const [library, setLibrary] = useState<MapLibrary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const box = container.current;
    if (!box) return;
    if (!canDraw()) {
      setFailed(true);
      return;
    }
    let gone = false;
    let asked = false;
    const watchers: IntersectionObserver[] = [];
    const watch = (rootMargin: string) => {
      const watcher = new IntersectionObserver(
        ([seen]) => {
          if (!seen.isIntersecting || asked) return;
          asked = true;
          Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')])
            .then(([m]) => !gone && setLibrary(() => m.default))
            .catch(() => !gone && setFailed(true));
        },
        { rootMargin },
      );
      watcher.observe(box);
      watchers.push(watcher);
    };
    watch('0px');
    const signs = ['scroll', 'pointermove', 'touchstart', 'keydown'] as const;
    const early = () => {
      signs.forEach((s) => window.removeEventListener(s, early));
      watch('600px');
    };
    signs.forEach((s) => window.addEventListener(s, early, { passive: true }));
    return () => {
      gone = true;
      signs.forEach((s) => window.removeEventListener(s, early));
      watchers.forEach((w) => w.disconnect());
    };
  }, [container]);

  return { library, failed };
}
