'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';

const LAST = 'massimino_last_user';
/** What this device kept so the log opens at once. Sets that were not sent yet stay, and go out when this person signs in again. */
const forget = (id: string) => {
  [`massimino_today:${id}`, `massimino_last:${id}`, 'massimino_library', LAST].forEach((key) => localStorage.removeItem(key));
};
const read = () => { try { return localStorage.getItem(LAST); } catch { return null; } };

/**
 * The signed-in person. Without a connection the session cannot be checked, so the last person
 * who used this device is taken: they see their own workout and nothing leaves the phone until
 * the server knows who they are. After signing out, what was kept for the start screen is removed.
 */
export function useUserId(): string | null {
  const { data, status } = useSession();
  const [offlineId, setOfflineId] = useState<string | null>(null);
  const id = data?.user?.id ?? null;

  useEffect(() => {
    if (status === 'loading') return;
    if (id) {
      setOfflineId(null);
      const before = read();
      try {
        if (before && before !== id) forget(before);
        localStorage.setItem(LAST, id);
      } catch { /* private mode */ }
      return;
    }
    const last = read();
    if (!last) return;
    let open = true;
    fetch('/api/auth/session')
      .then((r) => {
        if (r.ok && open) forget(last);
      })
      .catch(() => open && setOfflineId(last));
    return () => { open = false; };
  }, [id, status]);

  return id ?? offlineId;
}
