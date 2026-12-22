/**
 * Workout Templates API Route
 * Handles CRUD operations for workout templates
 */

import { NextRequest, NextResponse } from 'next/server';
import { inputProblem, isInvalidInput } from '@/lib/validation/input';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { UserRole } from '@prisma/client';
import { exerciseIdsFor } from '@/services/workout/library';
import {
  getWorkoutTemplates,
  createWorkoutTemplate,
  searchWorkoutTemplates,
  getMyTemplates
} from '@/core/database';
import { createWorkoutTemplateSchema } from '@/core/utils/workout-validation';

// ============================================================================
// GET /api/workout/templates
// ============================================================================

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // Check for specific query types
    const searchQuery = searchParams.get('search');
    const myTemplates = searchParams.get('my');
    // Lists and searches only ever show public ones; your own come with ?my=true
    const publicOnly = true;

    // Handle my templates request (requires auth)
    if (myTemplates === 'true') {
      const session = await getServerSession(authOptions);
      if (!session?.user?.id) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        );
      }

      const templates = await getMyTemplates(session.user.id);
      return NextResponse.json(templates);
    }

    // Handle search query
    if (searchQuery) {
      const limit = parseInt(searchParams.get('limit') || '20');
      const templates = await searchWorkoutTemplates(searchQuery, { limit, publicOnly });
      return NextResponse.json(templates);
    }

    // Parse filter options
    const category = searchParams.get('category');
    const difficulty = searchParams.get('difficulty');
    const priceRange = searchParams.get('priceRange');
    const minRating = searchParams.get('minRating') ? parseFloat(searchParams.get('minRating')!) : undefined;

    const filters: any = { publicOnly };
    if (category) filters.category = category;
    if (difficulty) filters.difficulty = difficulty;
    if (priceRange) filters.priceRange = priceRange;
    if (minRating) filters.minRating = minRating;

    // Get templates
    const templates = await getWorkoutTemplates(filters);
    return NextResponse.json(templates);
  } catch (error) {
    console.error('Error fetching workout templates:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ============================================================================
// POST /api/workout/templates
// ============================================================================

export async function POST(request: NextRequest) {
  try {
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
    const validatedData = createWorkoutTemplateSchema.parse(body);

    // Create template
    // Everyone can keep their own routines; publishing and selling them is for trainers
    const mayPublish = session.user.role === UserRole.TRAINER || session.user.role === UserRole.ADMIN;
    // An exercise that is not in the library is kept under its own name
    const ids = await exerciseIdsFor(validatedData.exercises.map((e) => e.exerciseId));
    const exercises = validatedData.exercises.map((e, i) => ({ ...e, exerciseId: ids[i]! }));
    const template = await createWorkoutTemplate({
      ...validatedData,
      exercises,
      ...(!mayPublish && { isPublic: false, price: undefined }),
      createdBy: session.user.id
    });

    return NextResponse.json({
      success: true,
      template,
      message: 'Workout template created successfully',
    });
  } catch (error) {
    console.error('Error creating workout template:', error);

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