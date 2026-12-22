/**
 * Individual Workout Template API Route
 * Handles operations for specific workout templates
 */

import { NextRequest, NextResponse } from 'next/server';
import { inputProblem, isInvalidInput } from '@/lib/validation/input';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { UserRole } from '@prisma/client';
import { exerciseIdsFor } from '@/services/workout/library';
import { canSeeTemplate } from '@/services/workout/template_access';
import {
  getWorkoutTemplateById,
  updateWorkoutTemplate,
  deleteWorkoutTemplate,
  purchaseTemplate,
  rateTemplate
} from '@/core/database';
import { updateWorkoutTemplateSchema, rateTemplateSchema } from '@/core/utils/workout-validation';

// ============================================================================
// GET /api/workout/templates/[id]
// ============================================================================

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const template = await getWorkoutTemplateById(params.id);

    if (!template || !(await canSeeTemplate(template, await getServerSession(authOptions)))) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(template);
  } catch (error) {
    console.error('Error fetching workout template:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ============================================================================
// PUT /api/workout/templates/[id]
// ============================================================================

export async function PUT(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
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

    // Check for special actions
    if (body.action === 'purchase') {
      const wanted = await getWorkoutTemplateById(params.id);
      if (!wanted || !(await canSeeTemplate(wanted, session))) {
        return NextResponse.json({ error: 'Template not found' }, { status: 404 });
      }
      // There is no payment step yet: never hand over something that has a price
      if (Number(wanted.price ?? 0) > 0) {
        return NextResponse.json({ error: 'Paid templates cannot be bought yet' }, { status: 402 });
      }
      const purchase = await purchaseTemplate(params.id, session.user.id);
      return NextResponse.json({
        success: true,
        purchase,
        message: 'Template purchased successfully'
      });
    }

    if (body.action === 'rate') {
      const validatedData = rateTemplateSchema.parse(body);
      const rating = await rateTemplate(params.id, session.user.id, validatedData);
      return NextResponse.json({
        success: true,
        rating,
        message: 'Template rated successfully'
      });
    }

    // Regular update - check ownership
    const template = await getWorkoutTemplateById(params.id);
    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    if (template.createdBy !== session.user.id && session.user.role !== UserRole.ADMIN) {
      return NextResponse.json(
        { error: 'You can only edit your own templates' },
        { status: 403 }
      );
    }

    // Validate update data
    const validatedData = updateWorkoutTemplateSchema.parse(body);

    // Update template
    const mayPublish = session.user.role === UserRole.TRAINER || session.user.role === UserRole.ADMIN;
    const ids = await exerciseIdsFor(validatedData.exercises?.map((e) => e.exerciseId) ?? []);
    const exercises = validatedData.exercises?.map((e, i) => ({ ...e, exerciseId: ids[i]! }));
    const updatedTemplate = await updateWorkoutTemplate(params.id, {
      ...validatedData,
      exercises,
      ...(!mayPublish && { isPublic: undefined, price: undefined }),
    });

    return NextResponse.json({
      success: true,
      template: updatedTemplate,
      message: 'Template updated successfully'
    });
  } catch (error) {
    console.error('Error updating workout template:', error);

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
// DELETE /api/workout/templates/[id]
// ============================================================================

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const template = await getWorkoutTemplateById(params.id);
    if (!template) {
      return NextResponse.json(
        { error: 'Template not found' },
        { status: 404 }
      );
    }

    if (template.createdBy !== session.user.id && session.user.role !== UserRole.ADMIN) {
      return NextResponse.json(
        { error: 'You can only delete your own templates' },
        { status: 403 }
      );
    }

    await deleteWorkoutTemplate(params.id);

    return NextResponse.json({
      success: true,
      message: 'Template deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting workout template:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}