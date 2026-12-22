// src/app/workout-log/page.tsx
'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { AthleteGallery } from '@/components/periodization/athlete_gallery';
import { Button } from '@/components/ui/button';
import { AthleteSessionDialog } from '@/components/workout-log/athlete_session_dialog';
import { BodyMetricsTab } from '@/components/workout-log/body_metrics_tab';
import { HabitsTab } from '@/components/workout-log/habits_tab';
import { HistoryTab } from '@/components/workout-log/history/history_tab';
import { ResponsiveTabNav, type WorkoutTab } from '@/components/workout-log/mobile_tab_nav';
import { MyProgramsTab } from '@/components/workout-log/my_programs_tab';
import { ProgramsTab } from '@/components/workout-log/programs_tab';
import { ProgressTab } from '@/components/workout-log/progress_tab';
import { RecommendationsCard } from '@/components/workout-log/recommendations_card';
import { TodayTab } from '@/components/workout-log/session/today_tab';

const TABS: WorkoutTab[] = ['today', 'my-programs', 'programs', 'athletes', 'history', 'metrics', 'progress', 'habits'];

function WorkoutLog() {
  const role = useSession().data?.user?.role;
  const isCoach = role === 'TRAINER' || role === 'ADMIN';
  const asked = useSearchParams().get('tab') as WorkoutTab | null;
  const [tab, setTab] = useState<WorkoutTab>('today');
  const [forAthlete, setForAthlete] = useState(false);

  useEffect(() => {
    if (asked && TABS.includes(asked)) setTab(asked);
  }, [asked]);

  // Keep this page on the device, so it opens in a gym without a signal
  useEffect(() => {
    void navigator.serviceWorker?.ready.then((worker) => worker.active?.postMessage('keep-workout-log'));
  }, []);

  // Keep the address on the open tab, so a reload or a shared link comes back to it
  const openTab = (next: WorkoutTab) => {
    setTab(next);
    window.history.replaceState(null, '', `/workout-log?tab=${next}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Workout Log</h1>
          <p className="text-muted-foreground">
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        {isCoach && <Button variant="outline" className="h-11" onClick={() => setForAthlete(true)}>Session for an athlete</Button>}
      </div>
      <div className="mb-5">
        <ResponsiveTabNav activeTab={tab} onTabChange={openTab} />
      </div>

      {tab === 'today' && <TodayTab onTab={openTab}><RecommendationsCard /></TodayTab>}
      {tab === 'history' && <HistoryTab onToday={() => openTab('today')} />}
      {tab === 'my-programs' && <MyProgramsTab onBrowse={() => openTab('programs')} />}
      {tab === 'programs' && <ProgramsTab />}
      {tab === 'athletes' && <AthleteGallery />}
      {tab === 'metrics' && <BodyMetricsTab />}
      {tab === 'progress' && <ProgressTab />}
      {tab === 'habits' && <HabitsTab />}

      {forAthlete && <AthleteSessionDialog onClose={() => setForAthlete(false)} />}
    </div>
  );
}

export default function WorkoutLogPage() {
  return (
    <Suspense fallback={<div className="mx-auto my-6 h-64 max-w-3xl animate-pulse rounded-card bg-muted" />}>
      <WorkoutLog />
    </Suspense>
  );
}
