'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { markAllRead, markRead, NotificationList, type AppNotification } from '@/components/notifications/notification_list';
import { notify } from '@/lib/notify';

const PER_PAGE = 20;

export function NotificationsPage() {
  const [notifications, setNotifications] = useState<AppNotification[] | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (wanted: number) => {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/notifications?type=history&limit=${PER_PAGE}&page=${wanted}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      // One that arrived meanwhile moves the pages: never show the same line twice
      setNotifications((shown) => {
        const before = wanted === 1 ? [] : (shown ?? []);
        const known = new Set(before.map(({ id }) => id));
        return [...before, ...(data.notifications as AppNotification[]).filter(({ id }) => !known.has(id))];
      });
      setPage(wanted);
      setPages(data.pagination.totalPages);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  const setRead = (which: (n: AppNotification) => boolean) =>
    setNotifications((all) => all && all.map((n) => (which(n) ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)));

  const readAll = async () => {
    if (await markAllRead()) setRead(() => true);
    else notify('That did not work. Please try again.', 'error');
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-brand-primary">Notifications</h1>
        <div className="flex flex-wrap gap-2">
          {notifications?.some((n) => !n.readAt) && (
            <Button variant="outline" className="min-h-11" onClick={readAll}>Mark all as read</Button>
          )}
          <Button variant="outline" className="min-h-11" asChild>
            <Link href="/dashboard/settings?tab=notifications">Settings</Link>
          </Button>
        </div>
      </div>
      {notifications && notifications.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <NotificationList
            notifications={notifications}
            onRead={(id) => void markRead(id).then((done) => done && setRead((n) => n.id === id))}
          />
        </div>
      )}
      {notifications?.length === 0 && <p className="py-10 text-center text-gray-600">No notifications yet</p>}
      {failed && (
        <div className="py-6 text-center" role="alert">
          <p className="mb-3 text-gray-700">We could not load your notifications.</p>
          <Button className="min-h-11" onClick={() => void load(notifications ? page + 1 : 1)}>Try again</Button>
        </div>
      )}
      {!notifications && !failed && <p className="py-10 text-center text-gray-600" role="status">Loading notifications...</p>}
      {!failed && notifications && page < pages && (
        <Button variant="outline" className="mt-4 min-h-11 w-full" disabled={loading} onClick={() => void load(page + 1)}>
          {loading ? 'Loading...' : 'Show more'}
        </Button>
      )}
    </main>
  );
}
