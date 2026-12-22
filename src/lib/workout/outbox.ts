/**
 * Changes on their way to the server. A set is saved on the phone the moment it is ticked and
 * sent when there is a connection, so a gym without coverage loses nothing.
 *
 * Every new set and session carries its own id: sending it twice saves it once.
 */

export interface Job {
  /** What it is about: "set:<id>" or "session:<id>". */
  about: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  body?: Record<string, unknown>;
  /** Sent at least once. It may have arrived although the answer got lost, so it can no longer be rewritten. */
  tried?: boolean;
}

export type Outcome = { job: Job; ok: true; data: any } | { job: Job; ok: false; message: string };

const RETRY_MS = [3_000, 10_000, 30_000, 60_000];

export class Outbox {
  private jobs: Job[] = [];
  private sending: Job | null = null;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();

  constructor(
    private key: string,
    private onOutcome: (outcome: Outcome) => void,
    private storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
    private send: typeof fetch = (url, init) => fetch(url, init)
  ) {
    try {
      this.jobs = JSON.parse(storage.getItem(key) ?? '[]');
    } catch {
      this.jobs = [];
    }
  }

  /** How many changes are still on this device only. */
  waiting = (): number => this.jobs.length;
  /** True when the last attempt did not reach the server. */
  stuck = (): boolean => this.failures > 0;
  has = (about: string): boolean => this.jobs.some((job) => job.about === about);

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  add(job: Job): void {
    // A set that has not left yet: change what will be sent instead of sending it twice
    const waiting = this.jobs.find((j) => !j.tried && j.about === job.about && j.method === 'POST');
    if (waiting && job.method === 'PUT') waiting.body = mergeSet(waiting.body, job.body);
    else if (waiting && job.method === 'DELETE') this.jobs = this.jobs.filter((j) => j.about !== job.about);
    else this.jobs.push(job);
    this.changed();
    void this.flush();
  }

  /** Forget everything waiting about these: the workout was discarded. */
  drop(abouts: string[]): void {
    this.jobs = this.jobs.filter((j) => j === this.sending || !abouts.includes(j.about));
    this.changed();
  }

  async flush(): Promise<void> {
    if (this.sending) return;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    while (this.jobs.length > 0) {
      const job = this.jobs[0];
      this.sending = job;
      job.tried = true;
      this.changed();
      const response = await this.send(job.url, {
        method: job.method,
        ...(job.body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(job.body) }),
      }).catch(() => null);
      this.sending = null;

      // No connection, a server problem, too many requests or signed out: keep it and try again
      if (!response || response.status >= 500 || response.status === 429 || response.status === 401) {
        this.failures++;
        this.changed();
        this.retry = setTimeout(() => void this.flush(), RETRY_MS[Math.min(this.failures, RETRY_MS.length) - 1]);
        return;
      }
      this.failures = 0;
      this.jobs = this.jobs.filter((j) => j !== job);
      this.changed();
      const data = await response.json().catch(() => null);
      // Already gone is as good as deleted
      if (response.ok || (job.method === 'DELETE' && response.status === 404)) this.onOutcome({ job, ok: true, data });
      else {
        const error = data?.error?.message ?? data?.error;
        this.onOutcome({ job, ok: false, message: typeof error === 'string' ? error : 'This could not be saved.' });
      }
    }
  }

  private changed(): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(this.jobs));
    } catch {
      // Full or private storage: the changes are still sent from memory
    }
    this.listeners.forEach((listener) => listener());
  }
}

/** Sets are sent as { entries: [set] }; a change to one is sent as the changed fields. */
function mergeSet(body: Job['body'], change: Job['body']): Job['body'] {
  const entries = body?.entries as Record<string, unknown>[] | undefined;
  if (!entries) return { ...body, ...change };
  const clean = Object.fromEntries(Object.entries({ ...entries[0], ...change }).filter(([, value]) => value !== null));
  return { ...body, entries: [clean] };
}
