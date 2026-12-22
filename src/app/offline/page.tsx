import { Button } from '@/components/ui/button';

export const metadata = { title: 'Offline', robots: { index: false } };

/** Plain links: without a connection the scripts of this page may not be on the device. */
export default function OfflinePage() {
  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4">
      <div className="max-w-sm text-center">
        <img src="/icons/icon-192x192.png" alt="" className="mx-auto mb-6 h-24 w-24" />
        <h1 className="mb-2 text-2xl font-bold">You are offline</h1>
        <p className="mb-6 text-muted-foreground">
          This page needs a connection. Your workout log also works without one: what you log is sent later.
        </p>
        <div className="flex flex-col gap-2">
          <Button asChild className="h-11"><a href="/workout-log">Open the workout log</a></Button>
          <Button asChild variant="outline" className="h-11"><a href="">Try again</a></Button>
        </div>
      </div>
    </div>
  );
}
