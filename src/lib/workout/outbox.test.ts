import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Outbox, type Job, type Outcome } from './outbox';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const set = (id: string, method: Job['method'], body?: Job['body']): Job => ({ about: `set:${id}`, method, url: `/${method}/${id}`, body });
const answer = (status: number, data: unknown = {}) => new Response(JSON.stringify(data), { status });
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('changes waiting for a connection', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const make = (send: any, storage = memory()) => {
    const outcomes: Outcome[] = [];
    return { box: new Outbox('k', (o) => outcomes.push(o), storage, send), outcomes, storage };
  };

  it('sends in order and reports each one', async () => {
    const send = vi.fn(async () => answer(200, { saved: true }));
    const { box, outcomes } = make(send);
    box.add(set('a', 'POST', { entries: [{ reps: 8 }] }));
    box.add(set('b', 'POST', { entries: [{ reps: 9 }] }));
    await settle();
    expect(send.mock.calls.map((c: any[]) => c[0])).toEqual(['/POST/a', '/POST/b']);
    expect(outcomes.map((o) => o.ok)).toEqual([true, true]);
    expect(box.waiting()).toBe(0);
  });

  it('keeps everything without a connection, survives a reload and sends it later', async () => {
    const offline = vi.fn(async () => Promise.reject(new TypeError('offline')));
    const { box, storage } = make(offline);
    box.add(set('a', 'POST', { entries: [{ reps: 8 }] }));
    box.add(set('b', 'POST', { entries: [{ reps: 9 }] }));
    await settle();
    expect([box.waiting(), box.stuck()]).toEqual([2, true]);

    const online = vi.fn(async () => answer(200));
    const later = make(online, storage);
    expect(later.box.waiting()).toBe(2);
    await later.box.flush();
    expect(online).toHaveBeenCalledTimes(2);
  });

  it('tries again by itself', async () => {
    const send = vi.fn().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(answer(200));
    const { box } = make(send);
    box.add(set('a', 'POST', { entries: [{}] }));
    await settle();
    expect(box.waiting()).toBe(1);
    await vi.advanceTimersByTimeAsync(3_000);
    expect([box.waiting(), box.stuck()]).toEqual([0, false]);
  });

  it('changes or drops a set that has not left yet', async () => {
    const send = vi.fn(async () => Promise.reject(new TypeError('offline')));
    const { box, storage } = make(send);
    box.add(set('first', 'POST', { entries: [{ reps: 1 }] }));
    box.add(set('a', 'POST', { entries: [{ reps: 8, userComments: 'x' }] }));
    await settle();
    box.add(set('a', 'PUT', { reps: 10, userComments: null }));
    expect(JSON.parse(storage.getItem('k')!)[1].body).toEqual({ entries: [{ reps: 10 }] });
    box.add(set('a', 'DELETE'));
    expect(box.has('set:a')).toBe(false);
    expect(box.waiting()).toBe(1);
  });

  it('a set that may have arrived is changed by a second message, never rewritten', async () => {
    const send = vi.fn(async () => Promise.reject(new TypeError('the answer got lost')));
    const { box, storage } = make(send);
    box.add(set('a', 'POST', { entries: [{ reps: 8 }] }));
    await settle();
    box.add(set('a', 'PUT', { reps: 10 }));
    box.add(set('a', 'DELETE'));
    expect(JSON.parse(storage.getItem('k')!).map((j: Job) => j.method)).toEqual(['POST', 'PUT', 'DELETE']);
  });

  it('gives up on what the server refuses, says why and goes on', async () => {
    const send = vi.fn().mockResolvedValueOnce(answer(400, { error: 'Reps must be positive' })).mockResolvedValue(answer(200));
    const { box, outcomes } = make(send);
    box.add(set('a', 'POST', { entries: [{}] }));
    box.add(set('b', 'POST', { entries: [{}] }));
    await settle();
    expect(outcomes[0]).toMatchObject({ ok: false, message: 'Reps must be positive' });
    expect(outcomes[1].ok).toBe(true);
  });

  it('waits when the person is signed out', async () => {
    const { box } = make(vi.fn(async () => answer(401)));
    box.add(set('a', 'POST', { entries: [{}] }));
    await settle();
    expect(box.waiting()).toBe(1);
  });
});
