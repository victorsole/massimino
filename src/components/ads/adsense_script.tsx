'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useCookieConsent } from '@/components/ui/cookie_consent';
import { ADSENSE_CLIENT_ID, adsAllowedOn } from '@/lib/adsense';

const SCRIPT_ID = 'google-adsense';

type AdsQueue = unknown[] & { pauseAdRequests?: 0 | 1 };

declare global {
  interface Window {
    adsbygoogle?: AdsQueue;
  }
}

/**
 * Loads Google AdSense after marketing consent, on the pages listed in src/lib/adsense.ts.
 * The script survives client-side navigation and cannot be unloaded, so ad requests are
 * paused when the visitor moves to a page without ads or withdraws consent.
 * The tag is added by hand: AdSense rejects the data-nscript attribute of next/script.
 */
export function AdSenseScript() {
  const consent = useCookieConsent();
  const pathname = usePathname();
  const allowed = Boolean(consent?.marketing) && adsAllowedOn(pathname);

  useEffect(() => {
    const loaded = document.getElementById(SCRIPT_ID) !== null;
    if (!allowed && !loaded) return;

    const queue: AdsQueue = (window.adsbygoogle = window.adsbygoogle || []);
    queue.pauseAdRequests = allowed ? 0 : 1;
    if (loaded) return;

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`;
    document.head.appendChild(script);
  }, [allowed]);

  return null;
}
