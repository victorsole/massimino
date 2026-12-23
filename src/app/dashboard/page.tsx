'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Dumbbell, Clock, TrendingUp, Flame, Search, Users } from 'lucide-react';
import { getWeightPreference, volumeForDisplay, type WeightPreference } from '@/lib/units';
import { useOnboardingTour } from '@/hooks/useOnboardingTour';
import { StatCard } from '@/components/dashboard/StatCard';
import { ActivityAnalytics } from '@/components/dashboard/ActivityAnalytics';
import { NutritionDonut } from '@/components/dashboard/NutritionDonut';
import { CaloriesChart, type MealCalories } from '@/components/dashboard/CaloriesChart';
import { MyAthletesDashboardSection } from '@/components/coaching/my-athletes-dashboard-section';

interface WeeklyStat {
  week: string;
  count: number;
}

interface DashboardData {
  workoutsThisWeek: number;
  totalSessions: number;
  totalVolume: number;
  currentStreak: number;
  weeklyStats: WeeklyStat[];
  thirtyDayStats: {
    totalSessions: number;
    sessionsTrend: number | null;
    totalVolume: number;
    volumeTrend: number | null;
    avgSessionDuration: number;
    durationTrend: number | null;
  } | null;
}

interface TodayNutrition {
  protein: number;
  carbs: number;
  fat: number;
  meals: MealCalories[];
  targetCalories: number | null;
}

const MEAL_LABELS: Array<[string, string]> = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['snack', 'Snack'],
  ['dinner', 'Dinner'],
];

const EMPTY_NUTRITION: TodayNutrition = {
  protein: 0,
  carbs: 0,
  fat: 0,
  meals: MEAL_LABELS.map(([, label]) => ({ label, calories: 0 })),
  targetCalories: null,
};

function formatVolume(volumeKg: number, unit: WeightPreference): string {
  const converted = volumeForDisplay(volumeKg, unit);
  if (converted >= 1000) return `${(converted / 1000).toFixed(1)}k`;
  return String(converted);
}

/** "+12% vs previous 30 days", or the fallback when there is nothing to compare with. */
function trendLabel(trend: number | null | undefined, fallback: string): string {
  return trend == null ? fallback : `${trend >= 0 ? '+' : ''}${trend}% vs previous 30 days`;
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [nutrition, setNutrition] = useState<TodayNutrition>(EMPTY_NUTRITION);
  const [nutritionLoading, setNutritionLoading] = useState(true);
  const [weightUnit, setWeightUnit] = useState<WeightPreference>('kg');
  const forceReplay = searchParams.get('tour') === 'replay';
  useOnboardingTour(forceReplay);

  useEffect(() => {
    setWeightUnit(getWeightPreference());
  }, []);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch('/api/dashboard/stats');
        if (res.ok) {
          const data = await res.json();
          setDashData({
            workoutsThisWeek: data.stats?.workoutsThisWeek ?? 0,
            totalSessions: data.stats?.totalSessions ?? 0,
            totalVolume: data.stats?.totalVolume ?? 0,
            currentStreak: data.stats?.currentStreak ?? 0,
            weeklyStats: data.stats?.weeklyStats ?? [],
            thirtyDayStats: data.thirtyDayStats ?? null,
          });
        }
      } catch {
        // Use fallback data
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  useEffect(() => {
    async function fetchNutrition() {
      try {
        // Same date convention as the nutrition page
        const today = new Date().toISOString().split('T')[0];
        const res = await fetch(`/api/nutrition?date=${today}`);
        if (res.ok) {
          const data = await res.json();
          const grouped: Record<string, Array<{ calories: number }>> = data.groupedLogs ?? {};
          setNutrition({
            protein: data.totals?.protein ?? 0,
            carbs: data.totals?.carbs ?? 0,
            fat: data.totals?.fat ?? 0,
            meals: MEAL_LABELS.map(([key, label]) => ({
              label,
              calories: (grouped[key] ?? []).reduce((sum, log) => sum + (log.calories || 0), 0),
            })),
            targetCalories: data.activePlan?.targetCalories ?? null,
          });
        }
      } catch {
        // Leave the empty state in place
      } finally {
        setNutritionLoading(false);
      }
    }
    fetchNutrition();
  }, []);

  const stats = dashData || {
    workoutsThisWeek: 0,
    totalSessions: 0,
    totalVolume: 0,
    currentStreak: 0,
    weeklyStats: [],
    thirtyDayStats: null,
  };

  const firstName = session?.user?.name?.split(' ')[0] || 'there';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Greeting */}
      <div data-tour="welcome">
        <h1 className="text-2xl font-bold text-gray-900 font-display">
          Welcome back, {firstName}!
        </h1>
        <p className="text-sm text-gray-500 mt-1">Here&apos;s your fitness overview for this week.</p>
      </div>

      {/* Stat cards */}
      <div data-tour="stat-cards" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          icon={Dumbbell}
          value={loading ? '...' : stats.workoutsThisWeek}
          label="Days Trained This Week"
          color="yellow"
          meta={`${stats.totalSessions} completed sessions in total`}
        />
        <StatCard
          icon={Clock}
          value={loading ? '...' : (stats.thirtyDayStats?.avgSessionDuration || '—')}
          unit={stats.thirtyDayStats?.avgSessionDuration ? 'min' : undefined}
          label="Avg Session"
          color="green"
          meta={trendLabel(stats.thirtyDayStats?.durationTrend, 'Last 30 days')}
        />
        <StatCard
          icon={TrendingUp}
          value={loading ? '...' : formatVolume(stats.totalVolume, weightUnit)}
          unit={weightUnit}
          label="Total Volume"
          color="pink"
          meta={`${formatVolume(stats.thirtyDayStats?.totalVolume ?? 0, weightUnit)} ${weightUnit} in the last 30 days`}
        />
        <StatCard
          icon={Flame}
          value={loading ? '...' : stats.currentStreak}
          unit={stats.currentStreak === 1 ? 'day' : 'days'}
          label="Current Streak"
          color="cyan"
          meta={stats.currentStreak > 0 ? 'Keep it up!' : 'Start your streak today!'}
        />
      </div>

      {/* Widget grid */}
      <div data-tour="widgets" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <ActivityAnalytics weeklyStats={stats.weeklyStats} />
        <NutritionDonut
          protein={nutrition.protein}
          carbs={nutrition.carbs}
          fat={nutrition.fat}
          loading={nutritionLoading}
        />
        <div className="md:col-span-2 xl:col-span-1">
          <CaloriesChart
            meals={nutrition.meals}
            targetCalories={nutrition.targetCalories}
            loading={nutritionLoading}
          />
        </div>
      </div>

      {/* My Athletes section (trainers only) */}
      {(session?.user?.role === 'TRAINER' || session?.user?.role === 'ADMIN') && (
        <MyAthletesDashboardSection />
      )}

      {/* Quick links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <a
          href="/exercises"
          data-tour="quick-exercises"
          className="flex items-center gap-4 p-4 bg-white rounded-xl shadow-sm hover:border-brand-primary/30 transition-colors group"
        >
          <div className="w-10 h-10 rounded-lg bg-brand-primary/10 flex items-center justify-center flex-shrink-0">
            <Search className="w-5 h-5 text-brand-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 group-hover:text-brand-primary transition-colors">Exercise Database</p>
            <p className="text-xs text-gray-500">Browse exercises by muscle group, equipment, and more</p>
          </div>
        </a>
        <a
          href="/community"
          data-tour="quick-community"
          className="flex items-center gap-4 p-4 bg-white rounded-xl shadow-sm hover:border-brand-primary/30 transition-colors group"
        >
          <div className="w-10 h-10 rounded-lg bg-[#4ADE80]/10 flex items-center justify-center flex-shrink-0">
            <Users className="w-5 h-5 text-[#4ADE80]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 group-hover:text-brand-primary transition-colors">Community & Teams</p>
            <p className="text-xs text-gray-500">Discover teams, connect with trainers, and join groups</p>
          </div>
        </a>
      </div>
    </div>
  );
}
