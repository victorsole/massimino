import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { prisma } from '@/core/database';
import { isCoachOf, sessionToRead } from '@/services/coaching/coach_access';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { sessionId } = await params;
    if (!(await sessionToRead(session.user, sessionId))) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    // Fetch the workout session with user
    const workoutSession = await prisma.workout_sessions.findUnique({
      where: { id: sessionId },
      include: {
        users_workout_sessions_userIdTousers: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        athlete_invitation: {
          select: {
            id: true,
            athleteName: true,
            athleteEmail: true,
          },
        },
      },
    });

    if (!workoutSession) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    // Fetch workout entries with exercises and media
    const workoutEntries = await prisma.workout_log_entries.findMany({
      where: { sessionId },
      include: {
        exercises: {
          include: {
            exercise_media: {
              // Others' photos and videos only once they are approved, as everywhere else
              where: { OR: [{ visibility: 'public', status: 'approved' }, { userId: session.user.id }] },
              select: {
                id: true,
                provider: true,
                url: true,
                title: true,
                thumbnailUrl: true,
                durationSec: true,
              },
              orderBy: {
                createdAt: 'desc',
              },
            },
          },
        },
      },
      orderBy: {
        order: 'asc',
      },
    });

    // In the order of the plan; "order" is stored as text
    const sortedEntries = [...workoutEntries].sort((a, b) => (parseInt(a.order) || 0) - (parseInt(b.order) || 0) || a.setNumber - b.setNumber);

    // Fetch session comments
    const comments = await prisma.workout_session_comments.findMany({
      where: { sessionId },
      include: {
        users: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    // How these exercises went before: the athlete's finished workouts, newest first.
    // A coach who only planned this session sees no more than the sessions they planned.
    const athleteId = workoutSession.userId;
    const seesAll = athleteId === session.user.id || session.user.role === 'ADMIN' || (athleteId !== null && (await isCoachOf(session.user.id, athleteId)));
    const history = athleteId === null ? [] : await prisma.workout_log_entries.findMany({
      where: {
        userId: athleteId,
        exerciseId: { in: Array.from(new Set(workoutEntries.map((entry) => entry.exerciseId))) },
        workout_sessions: { isComplete: true, id: { not: sessionId }, ...(!seesAll && { coachId: session.user.id }) },
      },
      include: { exercises: { select: { name: true } } },
      orderBy: [{ date: 'desc' }, { setNumber: 'asc' }],
      take: 200,
    });
    const historyByDate: Record<string, unknown[]> = {};
    for (const { exercises, ...entry } of history) {
      (historyByDate[entry.date.toISOString().slice(0, 10)] ??= []).push({ ...entry, exerciseName: exercises?.name ?? 'Exercise' });
    }

    // Format the response
    const formattedSession = {
      id: workoutSession.id,
      title: workoutSession.title || 'Workout Session',
      date: workoutSession.date,
      startTime: workoutSession.startTime,
      endTime: workoutSession.endTime,
      duration: workoutSession.duration,
      status: workoutSession.status || 'ACTIVE',
      isComplete: workoutSession.isComplete,
      athleteId: workoutSession.userId || workoutSession.athleteInvitationId,
      athleteName: workoutSession.users_workout_sessions_userIdTousers?.name ||
                   workoutSession.users_workout_sessions_userIdTousers?.email ||
                   workoutSession.athlete_invitation?.athleteName ||
                   workoutSession.athlete_invitation?.athleteEmail ||
                   'Pending Athlete',
      trainerId: workoutSession.coachId,
      notes: workoutSession.notes,
      totalVolume: workoutSession.totalVolume,
      totalSets: workoutSession.totalSets,
      totalReps: workoutSession.totalReps,
      exercises: sortedEntries.map((entry) => ({
        id: entry.id,
        exerciseId: entry.exerciseId,
        exerciseName: entry.exercises?.name || 'Unknown Exercise',
        category: entry.exercises?.category,
        muscleGroups: entry.exercises?.muscleGroups,
        equipment: entry.exercises?.equipment,
        order: entry.order,
        setNumber: entry.setNumber,
        setType: entry.setType,
        reps: entry.reps,
        weight: entry.weight,
        unit: entry.unit,
        intensity: entry.intensity,
        tempo: entry.tempo,
        restSeconds: entry.restSeconds,
        actualRPE: entry.actualRPE,
        targetRPE: entry.targetRPE,
        formQuality: entry.formQuality,
        coachFeedback: entry.coachFeedback,
        userComments: entry.userComments,
        personalRecord: entry.personalRecord,
        volumeRecord: entry.volumeRecord,
        media: entry.exercises?.exercise_media?.map((m: any) => ({
          id: m.id,
          provider: m.provider,
          url: m.url,
          title: m.title,
          thumbnailUrl: m.thumbnailUrl,
          durationSec: m.durationSec,
        })) || [],
      })),
      comments: comments.map((comment) => ({
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        userId: comment.userId,
        userName: comment.users.name || 'Member',
        userRole: comment.users.role,
      })),
      history: historyByDate,
    };

    return NextResponse.json(formattedSession);
  } catch (error: any) {
    console.error('Error fetching session data:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch session data' },
      { status: 500 }
    );
  }
}
