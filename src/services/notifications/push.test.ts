import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createECDH } from 'crypto';

const { db, send } = vi.hoisted(() => ({
  db: { device_tokens: { findMany: vi.fn(), deleteMany: vi.fn() } },
  send: vi.fn(),
}));
vi.mock('@/core/database/client', () => ({ prisma: db }));
vi.mock('web-push', () => ({ sendNotification: send }));
process.env.NEXTAUTH_SECRET = 'a secret for the test';

import { pushKeys, pushTo, subscriptionSchema } from './push';

const pair = createECDH('prime256v1');
const keys = { p256dh: pair.generateKeys('base64url'), auth: 'A'.repeat(22) };
const at = (endpoint: string) => ({ endpoint, keys });
const device = (endpoint: string) => ({ id: endpoint, token: JSON.stringify(at(endpoint)) });

describe('subscriptionSchema', () => {
  it('takes the push services of the browsers', () => {
    for (const address of [
      'https://fcm.googleapis.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://web.push.apple.com/abc',
      'https://db5p.notify.windows.com/w/?token=abc',
    ]) expect(subscriptionSchema.safeParse(at(address)).success, address).toBe(true);
  });
  it('takes nothing else: the server would call it', () => {
    for (const address of [
      'https://example.com/fcm.googleapis.com',
      'http://fcm.googleapis.com/fcm/send/abc',
      'https://fcm.googleapis.com.example.com/x',
      'https://fcm.googleapis.com:8443/x',
      'https://user@169.254.169.254/latest',
      'https://localhost/x',
      'not an address',
    ]) expect(subscriptionSchema.safeParse(at(address)).success, address).toBe(false);
  });
});

describe('pushKeys', () => {
  it('is a real pair, and always the same one', () => {
    const { publicKey, privateKey } = pushKeys()!;
    const check = createECDH('prime256v1');
    check.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    expect(check.getPublicKey('base64url')).toBe(publicKey);
    expect(Buffer.from(publicKey, 'base64url')).toHaveLength(65);
    expect(Buffer.from(privateKey, 'base64url')).toHaveLength(32);
    expect(pushKeys()).toEqual({ publicKey, privateKey });
  });
});

describe('pushTo', () => {
  beforeEach(() => vi.clearAllMocks());
  const message = { id: 'n1', title: 'Time to train', body: 'Legs', page: '/workout-log' };

  it('forgets a device that is gone and still reaches the others', async () => {
    const [gone, fine] = ['https://fcm.googleapis.com/gone', 'https://web.push.apple.com/fine'];
    db.device_tokens.findMany.mockResolvedValue([device(gone), device(fine)]);
    db.device_tokens.deleteMany.mockResolvedValue({ count: 1 });
    send.mockImplementation(async ({ endpoint }) => {
      if (endpoint === gone) throw Object.assign(new Error('gone'), { statusCode: 410 });
    });
    expect(await pushTo('ana', message)).toBe(1);
    expect(db.device_tokens.deleteMany).toHaveBeenCalledExactlyOnceWith({ where: { id: gone } });
    expect(JSON.parse(send.mock.calls[1]![1])).toEqual(message);
  });
  it('keeps the device when its service has a bad moment, and never calls an address that is not a push service', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db.device_tokens.findMany.mockResolvedValue([device('https://fcm.googleapis.com/busy'), { id: 'old', token: 'ExponentPushToken[x]' }, device('https://example.com/x')]);
    send.mockRejectedValue(Object.assign(new Error('busy'), { statusCode: 503 }));
    expect(await pushTo('ana', message)).toBe(0);
    expect(send).toHaveBeenCalledOnce();
    expect(db.device_tokens.deleteMany).not.toHaveBeenCalled();
  });
});
