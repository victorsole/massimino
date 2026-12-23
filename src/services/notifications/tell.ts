import type { NotificationType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { after } from 'next/server';
import { prisma } from '@/core/database/client';
import type { NoticeData } from '@/lib/notification_page';
import { deliver } from '@/services/notifications/push';

export interface Notice {
  userId: string;
  title: string;
  body: string;
  type?: NotificationType;
  data?: NoticeData;
}

/**
 * The one way to tell people something: a line in the bell, and a message on the devices where
 * they turned notifications on. Inside a transaction pass its client: the devices are only
 * told once the line really exists.
 */
export async function tell(notices: Notice | Notice[], db: Pick<Prisma.TransactionClient, 'push_notifications'> = prisma): Promise<void> {
  const rows = [notices].flat().map((notice) => ({ id: randomUUID(), type: 'GENERAL' as NotificationType, ...notice, data: notice.data as Prisma.InputJsonObject | undefined }));
  if (rows.length === 0) return;
  await db.push_notifications.createMany({ data: rows });
  const send = () => deliver(rows.map((row) => row.id)).catch((error) => console.error('Devices were not told:', error));
  try {
    // After the answer, so nobody waits for the push services
    after(send);
  } catch {
    // Outside a request (a script or a test) there is no "after"
    await send();
  }
}
