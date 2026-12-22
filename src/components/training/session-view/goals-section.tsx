// src/components/training/session-view/goals-section.tsx
'use client';
import { confirmAction } from '@/lib/notify';
import { save } from '@/lib/save';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, RefreshCw, Trash2, Target, TrendingUp, Trophy } from 'lucide-react';

type Goal = {
  id: string;
  type: string;
  description: string;
  targetValue: number | null;
  targetDate: Date | null;
  completed: boolean;
  completedAt: Date | null;
};

type GoalsSectionProps = {
  sessionId: string;
  onAddGoal: () => void;
  readOnly?: boolean;
};

const GROUPS = [
  { type: 'challenge', title: 'Challenges', Icon: Target, done: 'Completed' },
  { type: 'progress', title: 'Progress Goals', Icon: TrendingUp, done: 'Completed' },
  { type: 'outcome', title: 'Outcome Goals', Icon: Trophy, done: 'Achieved' },
];

const day = (date: Date | string) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function GoalsSection({ sessionId, onAddGoal, readOnly = false }: GoalsSectionProps) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchGoals();
  }, [sessionId]);

  const fetchGoals = async () => {
    setRefreshing(true);
    const response = await fetch(`/api/training/sessions/${sessionId}/goals`).catch(() => null);
    const data = response?.ok ? await response.json().catch(() => null) : null;
    if (data) setGoals(data.data.goals);
    setFailed(!data);
    setLoading(false);
    setRefreshing(false);
  };

  const change = async (goalId: string, method: 'PATCH' | 'DELETE', body?: { completed: boolean }) => {
    if (await save(`/api/training/sessions/${sessionId}/goals/${goalId}`, method, body)) void fetchGoals();
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (await confirmAction('Are you sure you want to delete this goal?')) void change(goalId, 'DELETE');
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center py-4">Loading goals...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center space-x-2">
            <Trophy className="h-5 w-5" />
            <span>Goals & Challenges</span>
          </CardTitle>
          <div className="flex items-center space-x-2">
            <Button
              onClick={fetchGoals}
              variant="outline"
              size="sm"
              disabled={refreshing}
              aria-label="Refresh the goals"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
            {!readOnly && (
              <Button onClick={onAddGoal} size="sm">
                <Plus className="h-4 w-4 mr-1" />
                Add Goal
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {goals.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Trophy className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>{failed ? 'The goals could not be loaded.' : 'No goals set for this session yet.'}</p>
            {!readOnly && (
              <Button onClick={onAddGoal} className="mt-4" variant="outline">
                <Plus className="h-4 w-4 mr-2" />
                Add First Goal
              </Button>
            )}
          </div>
        ) : (
          <>
            {GROUPS.filter(({ type }) => goals.some((goal) => goal.type === type)).map(({ type, title, Icon, done }) => (
              <div key={type} className="space-y-3">
                <h3 className="font-semibold text-sm flex items-center space-x-2">
                  <Icon className="h-4 w-4" aria-hidden />
                  <span>{title}</span>
                </h3>
                <ul className="space-y-2">
                  {goals.filter((goal) => goal.type === type).map((goal) => (
                    <li key={goal.id} className="flex items-start space-x-3 p-3 border rounded-lg">
                      <Checkbox
                        aria-label={`${goal.description}: done`}
                        checked={goal.completed}
                        onCheckedChange={(checked) => void change(goal.id, 'PATCH', { completed: checked === true })}
                        disabled={readOnly}
                      />
                      <div className="min-w-0 flex-1 break-words">
                        <p className={goal.completed ? 'line-through text-muted-foreground' : ''}>{goal.description}</p>
                        {goal.targetValue !== null && <p className="text-sm text-muted-foreground mt-1">Target: {goal.targetValue}</p>}
                        {goal.targetDate && <p className="text-xs text-muted-foreground">By: {day(goal.targetDate)}</p>}
                        {goal.completedAt && <Badge variant="secondary" className="mt-1">{done} {day(goal.completedAt)}</Badge>}
                      </div>
                      {!readOnly && (
                        <Button onClick={() => handleDeleteGoal(goal.id)} variant="ghost" size="icon" className="h-11 w-11" aria-label={`Delete the goal ${goal.description}`}>
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
