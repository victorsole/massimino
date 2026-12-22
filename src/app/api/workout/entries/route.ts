// src/app/api/workout/entries/route.ts
/**
 * Workout Log Entries API Route
 * Handles CRUD operations for workout log entries
 */

import { NextRequest, NextResponse } from 'next/server';
import { inputProblem, isInvalidInput } from '@/lib/validation/input';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { getWorkoutLogEntries, getWorkoutStats } from '@/core/database';
import { saveSet } from '@/services/workout/sets';
import {
  createWorkoutEntriesRequestSchema,
  workoutFilterOptionsSchema,
  workoutSortOptionsSchema,
  paginationSchema,
} from '@/core/utils/workout-validation';
import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/core/database';

// Helper function to check and award first workout bonus
async function checkFirstWorkoutBonus(userId: string) {
  try {
    // Check if this is the user's first workout entry
    const workoutCount = await prisma.workout_log_entries.count({
      where: { userId }
    });

    // If this is their first workout, check if they were invited
    if (workoutCount === 1) {
      const invitation = await prisma.invitations.findFirst({
        where: {
          receiverId: userId,
          status: 'ACCEPTED'
        },
        include: {
          users_invitations_senderIdTousers: { select: { id: true, role: true } }
        }
      });

      // Award bonus points to the trainer who invited them
      if (invitation && (invitation as any).users_invitations_senderIdTousers?.role === 'TRAINER') {
        await prisma.trainer_points.create({
          data: {
            trainerId: invitation.senderId,
            pointType: 'BONUS_FIRST_WORKOUT',
            points: 25,
            description: `First workout completed by invited user: ${invitation.email}`,
            sourceId: invitation.id
          }
        });

        console.log('First workout bonus awarded:', {
          trainerId: invitation.senderId,
          invitedUserId: userId,
          invitationId: invitation.id,
          points: 25
        });
      }
    }
  } catch (error) {
    console.error('Error checking first workout bonus:', error);
  }
}

// ============================================================================
// GET /api/workout/entries
// ============================================================================

export async function GET(request: NextRequest) {
  try {
    // Get user session
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);

    // The sets of one workout, in the order they were done: for its owner or its coach
    const sessionIdParam = searchParams.get('sessionId');
    if (sessionIdParam) {
      const entries = await prisma.workout_log_entries.findMany({
        where: {
          sessionId: sessionIdParam,
          workout_sessions: { OR: [{ userId: session.user.id }, { coachId: session.user.id }] },
        },
        include: { exercises: true },
        orderBy: [{ createdAt: 'asc' }, { setNumber: 'asc' }],
      });
      return NextResponse.json({ entries: entries.map((e) => ({ ...e, exercise: e.exercises })) });
    }

    const teamIdParam = searchParams.get('team_id');
    const userIdParam = searchParams.get('user_id') || searchParams.get('userId');
    
    // Parse query parameters
    const filtersParam = searchParams.get('filters');
    const sortParam = searchParams.get('sort');
    const paginationParam = searchParams.get('pagination');
    const statsParam = searchParams.get('stats');

    // If stats parameter is present, return workout statistics
    if (statsParam === 'true') {
      const dateRangeParam = searchParams.get('dateRange');
      let dateRange;
      
      if (dateRangeParam) {
        try {
          const { start, end } = JSON.parse(dateRangeParam);
          dateRange = { start: new Date(start), end: new Date(end) };
        } catch (error) {
          return NextResponse.json(
            { error: 'Invalid date range format' },
            { status: 400 }
          );
        }
      }

      const stats = await getWorkoutStats(session.user.id, dateRange);
      return NextResponse.json(stats);
    }

    // Parse filters
    let filters = {};
    if (filtersParam) {
      try {
        const parsedFilters = JSON.parse(filtersParam);
        const validatedFilters = workoutFilterOptionsSchema.parse(parsedFilters);
        filters = validatedFilters;
      } catch (error) {
        return NextResponse.json(
          { error: 'Invalid filters format' },
          { status: 400 }
        );
      }
    }

    // Parse sort options
    let sort: any = { field: 'date', direction: 'desc' as const };
    if (sortParam) {
      try {
        const parsedSort = JSON.parse(sortParam);
        const validatedSort = workoutSortOptionsSchema.parse(parsedSort);
        const typedSort: import('@/types/workout').WorkoutSortOptions = {
          field: validatedSort.field as any,
          direction: validatedSort.direction,
        };
        sort = typedSort as any;
      } catch (error) {
        return NextResponse.json(
          { error: 'Invalid sort format' },
          { status: 400 }
        );
      }
    }

    // Parse pagination
    let pagination = { page: 1, limit: 50 };
    if (paginationParam) {
      try {
        const parsedPagination = JSON.parse(paginationParam);
        const validatedPagination = paginationSchema.parse(parsedPagination);
        pagination = {
          page: validatedPagination.page ?? 1,
          limit: validatedPagination.limit ?? 50
        };
      } catch (error) {
        return NextResponse.json(
          { error: 'Invalid pagination format' },
          { status: 400 }
        );
      }
    }

    // Determine target user (trainer/admin may request member logs within team scope)
    let targetUserId = session.user.id;
    if (userIdParam && userIdParam !== session.user.id) {
      const role = (session.user as any).role;
      if (role === 'ADMIN') {
        targetUserId = userIdParam;
      } else if (role === 'TRAINER' && teamIdParam) {
        const { prisma } = await import('@/core/database');
        const rel = await prisma.team_members.findFirst({
          where: {
            teamId: teamIdParam,
            userId: userIdParam,
            status: 'ACTIVE',
            teams: { trainerId: session.user.id }
          }
        });
        if (rel) {
          targetUserId = userIdParam;
        } else {
          return NextResponse.json(
            { error: 'Forbidden' },
            { status: 403 }
          );
        }
      }
    }

    // Get workout log entries
    const result = await getWorkoutLogEntries(targetUserId, {
      filters,
      sort,
      pagination,
    });

    // Optional team filter (filter unified data by team flags if present)
    if (teamIdParam) {
      (result as any).entries = (result as any).entries.filter((e: any) => e.isTeamWorkout === true && (e.teamWorkoutId === teamIdParam));
      // Note: if unified flags use different field names, adjust here accordingly.
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching workout entries:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ============================================================================
// POST /api/workout/entries
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    // Get user session
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Parse request body
    const body = await request.json();
    
    // Validate request
    const validatedRequest = createWorkoutEntriesRequestSchema.parse(body);
    const { sessionId: _sessionId, entries } = validatedRequest;

    // Create workout entries
    const createdEntries: any[] = [];
    const errors: any[] = [];
    let temporary = false;

    for (const entryData of entries) {
      try {
        let targetUserId = session.user.id;
        let coachId: string | undefined = session.user.role === UserRole.TRAINER ? session.user.id : undefined;

        // Determine session and enforce RBAC
        const sessionId = entryData.sessionId || _sessionId;
        if (sessionId) {
          const targetSession = await prisma.workout_sessions.findUnique({ where: { id: sessionId } });
          if (!targetSession) {
            throw new Error('Session not found');
          }
          // Handle pending invited athlete sessions (no userId yet)
          if (!targetSession.userId) {
            throw new Error('Cannot add entries to pending athlete session');
          }
          if (targetSession.userId === session.user.id) {
            // Own session: everyone may log here, and a trainer is not their own coach
            coachId = undefined;
          } else if (session.user.role === UserRole.TRAINER) {
            const rel = await prisma.trainer_clients.findFirst({
              where: { status: 'ACTIVE', clientId: targetSession.userId, trainer_profiles: { userId: session.user.id } }
            });
            if (!rel) throw new Error('Forbidden');
            coachId = session.user.id;
          } else if (session.user.role !== UserRole.ADMIN) {
            throw new Error('Forbidden');
          }
          // Admin allowed
          targetUserId = targetSession.userId;
        } else {
          // No sessionId provided - allow users to create personal workout entries
          // targetUserId is already set to session.user.id (line 247)
          // This allows trainers and admins to log their own workouts
        }

        const entry = await saveSet(targetUserId, { ...entryData, sessionId }, coachId);
        createdEntries.push(entry);
        // The set is saved; a problem with the bonus must not say otherwise
        await checkFirstWorkoutBonus(targetUserId).catch((e) => console.error('First workout bonus:', e));
      } catch (error) {
        console.error('Error creating workout entry:', error);
        // P2003 and P2025: the exercise does not exist. Any other database error may pass, so it is
        // answered as a server fault and the app sends the set again later.
        const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : null;
        const unknownExercise = code === 'P2003' || code === 'P2025';
        const ours = error instanceof Error && error.constructor === Error;
        temporary ||= !unknownExercise && !ours;
        errors.push({
          entry: entryData,
          error: unknownExercise ? 'This exercise does not exist' : ours ? error.message : 'This set could not be saved',
        });
      }
    }

    // Return results
    if (errors.length === 0) {
      return NextResponse.json({
        success: true,
        entries: createdEntries,
        message: `Successfully created ${createdEntries.length} workout entries`,
      });
    } else if (createdEntries.length === 0) {
      const firstError = errors[0]?.error || 'Failed to create any workout entries';
      return NextResponse.json(
        { 
          success: false,
          error: firstError,
          errors,
          message: 'Failed to create any workout entries',
        },
        { status: temporary ? 503 : 400 }
      );
    } else {
      return NextResponse.json({
        success: true,
        entries: createdEntries,
        errors,
        message: `Created ${createdEntries.length} entries with ${errors.length} errors`,
      });
    }
  } catch (error) {
    console.error('Error creating workout entries:', error);
    if (isInvalidInput(error)) {
      return NextResponse.json(
        { error: inputProblem(error), details: error.issues },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
