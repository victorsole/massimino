import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/core/database';
import { nanoid } from 'nanoid';
import { hash } from 'bcryptjs';
import { joinCoach } from '@/services/coaching/join_coach';
import { transferPendingTeamMemberships } from '@/services/teams/pending_members';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const invitation = await prisma.athlete_invitations.findUnique({
      where: { token },
      include: {
        trainer: {
          select: {
            name: true,
            image: true,
            massiminoUsername: true,
            trainerBio: true,
          },
        },
      },
    });

    if (!invitation) {
      return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    }

    if (invitation.status !== 'PENDING') {
      return NextResponse.json({ error: 'Invitation already processed' }, { status: 400 });
    }

    if (invitation.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Invitation expired' }, { status: 400 });
    }

    return NextResponse.json({
      trainer: invitation.trainer,
      athleteEmail: invitation.athleteEmail,
      athleteName: invitation.athleteName,
      message: invitation.message,
    });
  } catch (error) {
    console.error('Error validating invitation:', error);
    return NextResponse.json(
      { error: 'Failed to validate invitation' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    const body = await request.json();
    const { name, password } = body;

    if (typeof password !== 'string' || password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters long' }, { status: 400 });
    }

    // Get invitation
    const invitation = await prisma.athlete_invitations.findUnique({
      where: { token },
    });

    if (!invitation) {
      return NextResponse.json({ error: 'Invitation not found' }, { status: 404 });
    }

    if (invitation.status !== 'PENDING') {
      return NextResponse.json({ error: 'Invitation already processed' }, { status: 400 });
    }

    if (invitation.expiresAt < new Date()) {
      return NextResponse.json({ error: 'Invitation expired' }, { status: 400 });
    }

    // Check if user already exists
    const existingUser = await prisma.users.findUnique({
      where: { email: invitation.athleteEmail.toLowerCase() },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json({ error: 'User already exists. Please log in.' }, { status: 400 });
    }

    // The account and the link with the coach are made together or not at all
    const hashedPassword = await hash(password, 10);
    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.users.create({
        data: {
          id: nanoid(),
          email: invitation.athleteEmail.toLowerCase(),
          name: name || invitation.athleteName || null,
          password: hashedPassword,
          role: 'CLIENT',
          status: 'ACTIVE',
          emailVerified: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        select: { id: true, name: true, email: true },
      });
      await joinCoach(tx, invitation, user);
      return user;
    });

    // Transfer pending team memberships
    await transferPendingTeamMemberships(invitation.id, newUser.id);

    return NextResponse.json({
      success: true,
      userId: newUser.id,
      message: 'Account created successfully',
    }, { status: 201 });
  } catch (error) {
    console.error('Error accepting invitation:', error);
    return NextResponse.json(
      { error: 'Failed to accept invitation' },
      { status: 500 }
    );
  }
}
