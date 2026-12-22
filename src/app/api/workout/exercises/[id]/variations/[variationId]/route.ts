/**
 * Individual Exercise Variation API Route
 * Handles operations for specific exercise variations
 */

import { mayEditLibrary } from '@/services/trainer/library_access';
import { NextRequest, NextResponse } from 'next/server';
import { inputProblem, isInvalidInput } from '@/lib/validation/input';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { UserRole } from '@prisma/client';
import {
  getExerciseVariationById,
  updateExerciseVariation,
  deleteExerciseVariation
} from '@/core/database';
import { updateExerciseVariationSchema } from '@/core/utils/workout-validation';

// ============================================================================
// GET /api/workout/exercises/[id]/variations/[variationId]
// ============================================================================

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string; variationId: string }> }
) {
  const params = await props.params;
  try {
    const variation = await getExerciseVariationById(params.variationId);

    if (!variation) {
      return NextResponse.json(
        { error: 'Exercise variation not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(variation);
  } catch (error) {
    console.error('Error fetching exercise variation:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ============================================================================
// PUT /api/workout/exercises/[id]/variations/[variationId]
// ============================================================================

export async function PUT(
  request: NextRequest,
  props: { params: Promise<{ id: string; variationId: string }> }
) {
  const params = await props.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Check if user is a trainer or admin
    if (!mayEditLibrary(session.user)) {
      return NextResponse.json(
        { error: 'Only verified trainers and admins can edit exercise variations' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validatedData = updateExerciseVariationSchema.parse(body);

    const variation = await updateExerciseVariation(params.variationId, validatedData);

    if (!variation) {
      return NextResponse.json(
        { error: 'Exercise variation not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      variation,
      message: 'Exercise variation updated successfully'
    });
  } catch (error) {
    console.error('Error updating exercise variation:', error);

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

// ============================================================================
// DELETE /api/workout/exercises/[id]/variations/[variationId]
// ============================================================================

export async function DELETE(
  _request: NextRequest,
  props: { params: Promise<{ id: string; variationId: string }> }
) {
  const params = await props.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Check if user is a trainer or admin
    if (!mayEditLibrary(session.user)) {
      return NextResponse.json(
        { error: 'Only verified trainers and admins can delete exercise variations' },
        { status: 403 }
      );
    }

    const success = await deleteExerciseVariation(params.variationId);

    if (!success) {
      return NextResponse.json(
        { error: 'Exercise variation not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Exercise variation deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting exercise variation:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
