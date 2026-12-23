// Notifications on this device: what the browser can do, turning them on and off.

/** `install`: on an iPhone or iPad, only Massimino on the home screen may send notifications. */
export type PushSupport = 'ready' | 'install' | 'blocked' | 'none';

const ROUTE = '/api/notifications/register-device';
/** Whose notifications this browser shows, so the subscription can be renewed for them only. */
const OWNER = 'massimino_push_owner';
const CHECKED = 'massimino_push_checked';

export function pushSupport(): PushSupport {
  const ready = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (ready) return Notification.permission === 'denied' ? 'blocked' : 'ready';
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return apple ? 'install' : 'none';
}

/** The worker, or nothing when there is none (it only runs in production). */
const worker = () => navigator.serviceWorker?.getRegistration().catch(() => undefined);

export async function isDeviceOn(userId: string): Promise<boolean> {
  if (pushSupport() !== 'ready' || Notification.permission !== 'granted' || localStorage.getItem(OWNER) !== userId) return false;
  return !!(await (await worker())?.pushManager.getSubscription());
}

const send = (method: string, body: unknown) =>
  fetch(ROUTE, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const sameKey = (key: ArrayBuffer | null | undefined, publicKey: string) =>
  !!key && btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === publicKey;

/** Call it from a tap: browsers only ask for permission then. */
export async function turnDeviceOn(userId: string): Promise<'on' | 'blocked' | 'failed'> {
  try {
    if ((await Notification.requestPermission()) !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'failed';
    const registration = await worker();
    const answer = await fetch(ROUTE);
    if (!registration || !answer.ok) return 'failed';
    const { publicKey } = (await answer.json()).data;
    await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    // Made with an earlier key of the site: nothing would arrive
    if (subscription && !sameKey(subscription.options.applicationServerKey, publicKey)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
    const { endpoint, keys } = subscription.toJSON();
    if (!(await send('POST', { subscription: { endpoint, keys } })).ok) return 'failed';
    localStorage.setItem(OWNER, userId);
    return 'on';
  } catch (error) {
    console.error('Notifications could not be turned on:', error);
    return 'failed';
  }
}

export async function turnDeviceOff(): Promise<void> {
  localStorage.removeItem(OWNER);
  const subscription = await (await worker())?.pushManager.getSubscription();
  if (!subscription) return;
  await send('DELETE', { endpoint: subscription.endpoint }).catch(() => {});
  await subscription.unsubscribe();
}

/** Before signing out: the next person on this device must not see your notifications. Never holds signing out. */
export async function leaveDevice(): Promise<void> {
  try {
    if (!localStorage.getItem(OWNER)) return;
    await Promise.race([turnDeviceOff(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  } catch {}
}

/** Once a visit: browsers replace subscriptions now and then, and an old one receives nothing. */
export async function renewDevice(userId: string): Promise<void> {
  try {
    if (localStorage.getItem(OWNER) !== userId || sessionStorage.getItem(CHECKED)) return;
    if (pushSupport() !== 'ready' || Notification.permission !== 'granted') return;
    sessionStorage.setItem(CHECKED, '1');
    await turnDeviceOn(userId);
  } catch {}
}
