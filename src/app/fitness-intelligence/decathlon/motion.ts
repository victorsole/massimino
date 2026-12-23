/** Someone who asked their device for less movement sees the end of every movement at once */
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Ticker {
  /** Starts drawing, if it is not drawing already */
  wake(): void;
  stop(): void;
}

/**
 * Calls `step` for every frame while `el` is on the screen, until `step` returns false.
 * At rest nothing is drawn: wake it when something changes.
 */
export function ticker(el: Element, step: (seconds: number, now: number) => boolean): Ticker {
  let frame = 0;
  let last = 0;
  let seen = false;
  let stopped = false;
  const run = (now: number) => {
    frame = 0;
    const seconds = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (step(seconds, now)) wake();
  };
  const wake = () => {
    if (frame || !seen || stopped || document.hidden) return;
    frame = requestAnimationFrame(run);
  };
  const start = () => {
    last = performance.now();
    wake();
  };
  const watch = new IntersectionObserver(
    ([entry]) => {
      seen = entry.isIntersecting;
      if (seen) start();
    },
    { rootMargin: '80px' },
  );
  watch.observe(el);
  document.addEventListener('visibilitychange', start);
  return {
    wake: () => {
      if (!frame) last = performance.now();
      wake();
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      document.removeEventListener('visibilitychange', start);
    },
  };
}

export const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
/** Slow at both ends */
export const smooth = (x: number) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};
