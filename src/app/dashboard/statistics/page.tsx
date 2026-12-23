'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, TrendingDown, BarChart3 } from 'lucide-react';
import { getWeightPreference, volumeForDisplay, type WeightPreference } from '@/lib/units';

interface ThirtyDayStats {
  totalSessions: number;
  sessionsTrend: number | null;
  totalVolume: number;
  volumeTrend: number | null;
  avgSessionDuration: number;
  durationTrend: number | null;
}

interface WeeklyStat {
  week: string;
  count: number;
}

interface PersonalRecord {
  id: string;
  recordType: string;
  value: number;
  unit: string;
  exercises?: { name: string } | null;
}

interface StatsData {
  totalSessions: number;
  totalVolume: number;
  currentStreak: number;
  weeklyStats: WeeklyStat[];
}

interface StatCardData {
  title: string;
  period: string;
  value: string;
  /** Change against the previous period; null when there is nothing to compare with. */
  trend?: number | null;
  note?: string;
  bars?: WeeklyStat[];
}

function buildStatCards(
  stats: StatsData | null,
  thirtyDay: ThirtyDayStats | null,
  weeklyStats: WeeklyStat[],
  weightUnit: WeightPreference
): StatCardData[] {
  const streak = stats?.currentStreak ?? 0;
  const volume = (kg: number) => `${volumeForDisplay(kg, weightUnit).toLocaleString('en-GB')} ${weightUnit}`;

  return [
    {
      title: 'Completed Sessions',
      period: 'Last 30 days',
      value: (thirtyDay?.totalSessions ?? 0).toLocaleString('en-GB'),
      trend: thirtyDay?.sessionsTrend ?? null,
      note: `${(stats?.totalSessions ?? 0).toLocaleString('en-GB')} in total`,
    },
    {
      title: 'Volume Lifted',
      period: 'Last 30 days',
      value: volume(thirtyDay?.totalVolume ?? 0),
      trend: thirtyDay?.volumeTrend ?? null,
      note: `${volume(stats?.totalVolume ?? 0)} in total`,
    },
    {
      title: 'Average Duration',
      period: 'Last 30 days',
      value: thirtyDay?.avgSessionDuration ? `${thirtyDay.avgSessionDuration} min` : '—',
      trend: thirtyDay?.durationTrend ?? null,
      note: thirtyDay?.avgSessionDuration ? undefined : 'No timed sessions in this period',
    },
    {
      title: 'Current Streak',
      period: 'Today',
      value: `${streak} ${streak === 1 ? 'day' : 'days'}`,
      note: streak > 0 ? 'Keep it up' : 'Log a workout to start one',
    },
    {
      title: 'Days Trained',
      period: 'Last 4 weeks',
      value: weeklyStats.reduce((sum, w) => sum + w.count, 0).toLocaleString('en-GB'),
      note: 'Per week, by the Monday it starts',
      bars: weeklyStats,
    },
  ];
}

function LoadingSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="bg-white rounded-2xl shadow-sm p-6 animate-pulse">
          <div className="flex items-center justify-between mb-4">
            <div className="h-4 bg-gray-100 rounded w-1/3" />
            <div className="h-3 bg-gray-100 rounded w-1/4" />
          </div>
          <div className="h-8 bg-gray-100 rounded w-1/2 mb-2" />
          <div className="h-4 bg-gray-100 rounded w-1/4 mb-4" />
          <div className="flex items-end gap-1 h-[80px] bg-gray-50 rounded-lg p-2">
            {[1, 2, 3, 4].map((j) => (
              <div key={j} className="flex-1 bg-gray-100 rounded-sm" style={{ height: '30%' }} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function StatisticsPage() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [thirtyDay, setThirtyDay] = useState<ThirtyDayStats | null>(null);
  const [weeklyStats, setWeeklyStats] = useState<WeeklyStat[]>([]);
  const [personalRecords, setPersonalRecords] = useState<PersonalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [weightUnit, setWeightUnit] = useState<WeightPreference>('kg');

  useEffect(() => {
    setWeightUnit(getWeightPreference());
  }, []);

  useEffect(() => {
    async function fetchData() {
      try {
        const [dashRes, analyticsRes] = await Promise.all([
          fetch('/api/dashboard/stats'),
          fetch('/api/workout/analytics?type=personal-records'),
        ]);

        if (dashRes.ok) {
          const data = await dashRes.json();
          setStats(data.stats ?? null);
          setThirtyDay(data.thirtyDayStats ?? null);
          setWeeklyStats(data.stats?.weeklyStats ?? []);
        }

        if (analyticsRes.ok) {
          const data = await analyticsRes.json();
          setPersonalRecords(Array.isArray(data) ? data : []);
        }
      } catch {
        // silently fail
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const statCards = buildStatCards(stats, thirtyDay, weeklyStats, weightUnit);

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 font-display">Statistics</h1>
        <p className="text-sm text-gray-500 mt-1">Detailed analytics of your fitness journey.</p>
      </div>

      {loading ? (
        <LoadingSkeleton />
      ) : stats === null && thirtyDay === null ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
            <BarChart3 className="w-8 h-8 text-gray-300" />
          </div>
          <h3 className="text-base font-semibold text-gray-900 mb-1">No statistics yet</h3>
          <p className="text-sm text-gray-500 max-w-xs">
            Start logging workouts to see your statistics and trends here.
          </p>
          <a
            href="/workout-log"
            className="mt-4 px-4 py-2 bg-brand-primary text-white text-sm font-medium rounded-lg hover:bg-[#1e3a4d] transition-colors"
          >
            Log a Workout
          </a>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-4">
            {statCards.map((s, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl shadow-sm p-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-base font-semibold text-gray-900">{s.title}</h4>
                  <span className="text-xs text-muted-foreground">{s.period}</span>
                </div>

                <p className="text-3xl font-bold text-gray-900 mb-2">{s.value}</p>

                {s.trend != null && (
                  <div className={`flex items-center gap-1 text-sm ${s.trend >= 0 ? 'text-green-700' : 'text-pink-700'}`}>
                    {s.trend >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                    <span>{s.trend >= 0 ? '+' : ''}{s.trend}% vs previous 30 days</span>
                  </div>
                )}
                {s.note && <p className="text-sm text-gray-500">{s.note}</p>}

                {s.bars && (
                  <div className="flex items-end gap-2 mt-4 bg-gray-50 rounded-lg p-2">
                    {s.bars.map((w) => (
                      <div key={w.week} className="flex-1 min-w-0 text-center">
                        <div className="flex items-end h-[60px]">
                          <div
                            className="w-full bg-brand-primary rounded-sm"
                            style={{ height: `${Math.max((w.count / 7) * 100, 4)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-gray-500">{w.week}: {w.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Personal Records */}
          {personalRecords.length > 0 && (
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Personal Records</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {personalRecords.slice(0, 6).map((pr) => (
                  <div
                    key={pr.id}
                    className="bg-white rounded-xl shadow-sm p-4 flex items-center gap-3"
                  >
                    <div className="w-10 h-10 rounded-lg bg-[#E8C547]/15 flex items-center justify-center flex-shrink-0">
                      <span className="text-lg">&#127942;</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {pr.exercises?.name ?? pr.recordType}
                      </p>
                      <p className="text-xs text-gray-500">
                        {pr.value} {pr.unit}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
