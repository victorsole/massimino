import { beforeEach, describe, expect, it, vi } from 'vitest';

const { db, after, revalidate, notify, tasks } = vi.hoisted(() => ({
  db: { users: { findFirst: vi.fn() }, exercises: { findMany: vi.fn() } },
  after: vi.fn(),
  revalidate: vi.fn(),
  notify: vi.fn(),
  tasks: [] as Promise<unknown>[],
}));
vi.mock('@/core/database/client', () => ({ prisma: db }));
vi.mock('next/server', () => ({ after }));
vi.mock('next/cache', () => ({ revalidatePath: revalidate }));
vi.mock('@/lib/indexnow', () => ({ notifyIndexNow: notify }));

import { watchExercises, watchProfile } from './page_news';

const bio = (name: string) => `https://massimino.fitness/bio/${name}`;
const listed = (name: string) => ({ massiminoUsername: name });
const announced = async (): Promise<string[]> => {
  await Promise.all(tasks);
  return [...new Set<string>(notify.mock.calls.flatMap(([urls]) => urls))].sort();
};

beforeEach(() => {
  vi.resetAllMocks();
  tasks.length = 0;
  after.mockImplementation((task: () => Promise<unknown>) => tasks.push(task()));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

/** What the page was before saving, and what it is after. */
async function profile(before: unknown, now: unknown, options?: { onlyIfListed: boolean }) {
  db.users.findFirst.mockResolvedValueOnce(before).mockResolvedValueOnce(now);
  (await watchProfile('u1'))(options);
  return announced();
}

describe('watchProfile', () => {
  it('announces a new listing', async () => {
    expect(await profile(null, listed('ana'))).toEqual([bio('ana')]);
  });
  it('announces an edit', async () => {
    expect(await profile(listed('ana'), listed('ana'))).toEqual([bio('ana')]);
  });
  it('sends the old and the new address after a change of username', async () => {
    expect(await profile(listed('ana'), listed('bea'))).toEqual([bio('ana'), bio('bea')]);
  });
  it('sends the old address when the page is unlisted', async () => {
    expect(await profile(listed('ana'), null, { onlyIfListed: true })).toEqual([bio('ana')]);
  });
  it('stays silent on an edit with onlyIfListed', async () => {
    expect(await profile(listed('ana'), listed('ana'), { onlyIfListed: true })).toEqual([]);
  });
  it('never throws when the database fails', async () => {
    db.users.findFirst.mockRejectedValue(new Error('down'));
    (await watchProfile('u1'))();
    expect(await announced()).toEqual([]);
  });
  it('never throws when after() does', async () => {
    after.mockImplementation(() => {
      throw new Error('outside a request');
    });
    db.users.findFirst.mockResolvedValue(listed('ana'));
    const tell = await watchProfile('u1');
    expect(() => tell()).not.toThrow();
  });
});

const guide = ['one', 'two', 'three'].map((step) => `${step} ${'word '.repeat(30)}`).join('\n');
const exercise = (slug: string, instructions = guide, isActive = true) => ({ id: 'e1', slug, instructions, isActive });
const url = (slug: string) => `https://massimino.fitness/exercises/${slug}`;

async function exercises(before: unknown[], now: unknown[]) {
  db.exercises.findMany.mockResolvedValueOnce(before).mockResolvedValueOnce(now);
  await (await watchExercises(['e1']))();
  return announced();
}

describe('watchExercises', () => {
  it('sends the old and the new address and refreshes both pages first', async () => {
    expect(await exercises([exercise('squat')], [exercise('front-squat')])).toEqual([url('front-squat'), url('squat')]);
    expect(revalidate).toHaveBeenCalledWith('/exercises/squat');
    expect(revalidate).toHaveBeenCalledWith('/exercises/front-squat');
    expect(revalidate).toHaveBeenCalledWith('/exercises/muscles/[muscle]', 'page');
    expect(Math.max(...revalidate.mock.invocationCallOrder)).toBeLessThan(notify.mock.invocationCallOrder[0]!);
  });
  it('sends the address of a deactivated exercise', async () => {
    expect(await exercises([exercise('squat')], [exercise('squat', guide, false)])).toEqual([url('squat')]);
  });
  it('refreshes a short guide but does not announce it', async () => {
    expect(await exercises([exercise('stretch', 'Reach.')], [exercise('stretch', 'Reach far.')])).toEqual([]);
    expect(revalidate).toHaveBeenCalledWith('/exercises/stretch');
  });
  it('stays silent when nothing on the page changed', async () => {
    expect(await exercises([exercise('squat')], [exercise('squat')])).toEqual([]);
    expect(revalidate).not.toHaveBeenCalled();
  });
  it('stays silent when the old state could not be read', async () => {
    db.exercises.findMany.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([exercise('squat')]);
    await (await watchExercises(['e1']))();
    expect(await announced()).toEqual([]);
  });
  it('never throws when the database fails', async () => {
    db.exercises.findMany.mockRejectedValue(new Error('down'));
    await (await watchExercises(['e1']))();
    expect(await announced()).toEqual([]);
  });
});
