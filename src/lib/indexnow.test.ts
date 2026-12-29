import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { INDEXNOW_KEY, notifyIndexNow } from './indexnow';

const send = vi.fn();
const sent = (call = 0): string[] => JSON.parse(send.mock.calls[call]![1].body).urlList;
const page = (name: string) => `https://massimino.fitness/${name}`;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', send);
  vi.stubEnv('VERCEL_ENV', 'production');
  send.mockReset().mockResolvedValue({ status: 200 });
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('notifyIndexNow', () => {
  it('sends nothing outside production', async () => {
    for (const env of ['preview', 'development', '']) {
      vi.stubEnv('VERCEL_ENV', env);
      await notifyIndexNow([page('a')]);
    }
    expect(send).not.toHaveBeenCalled();
  });

  it('refuses other hosts, www and bad addresses', async () => {
    const others = ['https://example.com/a', 'https://www.massimino.fitness/a', 'https://bio.massimino.fitness/a', '/a', 'not an address'];
    await notifyIndexNow(others);
    expect(send).not.toHaveBeenCalled();
    await notifyIndexNow([...others, page('good')]);
    expect(sent()).toEqual([page('good')]);
  });

  it('removes duplicates', async () => {
    await notifyIndexNow([page('twice'), page('twice')]);
    expect(sent()).toEqual([page('twice')]);
  });

  it('does not send the same address twice within 5 minutes, but does after', async () => {
    await notifyIndexNow([page('again')]);
    vi.advanceTimersByTime(5 * 60_000 - 1);
    await notifyIndexNow([page('again')]);
    expect(send).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    await notifyIndexNow([page('again')]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not throw when the request fails', async () => {
    send.mockRejectedValue(new Error('offline'));
    await expect(notifyIndexNow([page('offline')])).resolves.toBeUndefined();
  });

  it('has its key file, holding exactly the key', () => {
    const file = `public/${INDEXNOW_KEY}.txt`;
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, 'utf8')).toBe(INDEXNOW_KEY);
  });
});
