'use client';

import { useRouter } from 'next/navigation';
import { Bell, Calendar, Dumbbell, MessageCircle, TrendingUp, Trophy } from 'lucide-react';
import { pageOf, type NoticeData } from '@/lib/notification_page';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  type: string;
  createdAt: string;
  readAt?: string | null;
  data?: NoticeData | null;
}

const ICONS: Record<string, typeof Bell> = {
  MESSAGE: MessageCircle,
  WORKOUT_REMINDER: Dumbbell,
  SESSION_INVITE: Calendar,
  PROGRESS_UPDATE: TrendingUp,
  ACHIEVEMENT: Trophy,
};

const post = (body: object) =>
  fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((res) => res.ok)
    .catch(() => false);

export const markRead = (notificationId: string) => post({ action: 'mark_read', notificationId });
export const markAllRead = () => post({ action: 'mark_all_read' });

function ago(date: string): string {
  const minutes = (Date.now() - new Date(date).getTime()) / 60_000;
  if (minutes < 60) return 'Just now';
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 7 * 24 * 60) return `${Math.floor(minutes / 1440)}d ago`;
  return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The same rows in the bell and on the page. `onRead` runs when an unread one is opened. */
export function NotificationList({ notifications, onRead, onLeave }: {
  notifications: AppNotification[];
  onRead: (id: string) => void;
  onLeave?: () => void;
}) {
  const router = useRouter();
  return (
    <ul className="divide-y divide-gray-100">
      {notifications.map((notification) => {
        const Icon = ICONS[notification.type] ?? Bell;
        const unread = !notification.readAt;
        return (
          <li key={notification.id}>
            <button
              type="button"
              className={`flex w-full items-start gap-3 p-3 text-left hover:bg-gray-50 ${unread ? 'bg-blue-50' : ''}`}
              onClick={() => {
                if (unread) onRead(notification.id);
                const page = pageOf(notification.type, notification.data);
                if (!page) return;
                onLeave?.();
                router.push(page);
              }}
            >
              <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-600" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-gray-900">{notification.title}</span>
                <span className="mt-1 line-clamp-3 block text-xs text-gray-600">{notification.body}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{ago(notification.createdAt)}</span>
              </span>
              {unread && (
                <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-blue-500">
                  <span className="sr-only">Unread</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
