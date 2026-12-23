import { createECDH, hkdfSync } from 'crypto';
import { sendNotification } from 'web-push';
import { z } from 'zod';
import { prisma } from '@/core/database/client';
import { appUrl } from '@/lib/app-url';
import { pageOf, type NoticeData } from '@/lib/notification_page';

// The server calls the address a browser gives it, so only the push services of the browsers count
const PUSH_HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;

export const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine((address) => {
    if (!URL.canParse(address)) return false;
    const { protocol, hostname, port } = new URL(address);
    return protocol === 'https:' && !port && PUSH_HOSTS.test(hostname);
  }, 'Not a push service'),
  keys: z.object({ p256dh: z.string().min(80).max(100), auth: z.string().min(16).max(40) }),
});
export type Subscription = z.infer<typeof subscriptionSchema>;

let keys: { publicKey: string; privateKey: string } | null = null;

/**
 * The key pair that proves to the push services that a message comes from this site. It is derived
 * from NEXTAUTH_SECRET, so there is nothing to set up. A new secret ends the existing
 * subscriptions, and each device renews its own on the next visit.
 */
export function pushKeys() {
  if (keys) return keys;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  const pair = createECDH('prime256v1');
  pair.setPrivateKey(Buffer.from(hkdfSync('sha256', secret, '', 'massimino web push 1', 32)));
  // A leading zero falls off the private key, and the library wants all 32 bytes
  const privateKey = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32);
  keys = { publicKey: pair.getPublicKey('base64url'), privateKey: privateKey.toString('base64url') };
  return keys;
}

export interface PushMessage {
  id?: string;
  title: string;
  body: string;
  page: string | null;
}

/** To every device of one person. Never throws: the bell has the notification anyway. */
export async function pushTo(userId: string, message: PushMessage): Promise<number> {
  const pair = pushKeys();
  if (!pair) return 0;
  const devices = await prisma.device_tokens.findMany({ where: { userId, isActive: true, platform: 'WEB' }, select: { id: true, token: true } });
  const payload = JSON.stringify({ ...message, title: message.title.slice(0, 120), body: message.body.slice(0, 300) });
  const sent = await Promise.all(
    devices.map(async ({ id, token }) => {
      try {
        const address = subscriptionSchema.safeParse(JSON.parse(token));
        if (!address.success) return false;
        await sendNotification(address.data, payload, {
          vapidDetails: { subject: appUrl(), ...pair },
          TTL: 12 * 3600,
          urgency: 'high',
          timeout: 8000,
        });
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // The browser was removed, notifications were turned off there, or our key changed
        if (status === 404 || status === 410 || status === 403) await prisma.device_tokens.deleteMany({ where: { id } }).catch(() => {});
        else console.error('A push message was not delivered:', status ?? (error as Error).message);
        return false;
      }
    })
  );
  return sent.filter(Boolean).length;
}

/** Sends stored notifications to the devices of their owners. */
export async function deliver(ids: string[]): Promise<void> {
  const rows = await prisma.push_notifications.findMany({ where: { id: { in: ids } }, select: { id: true, userId: true, title: true, body: true, type: true, data: true } });
  await Promise.all(rows.map((row) => pushTo(row.userId, { id: row.id, title: row.title, body: row.body, page: pageOf(row.type, row.data as NoticeData | null) })));
}
