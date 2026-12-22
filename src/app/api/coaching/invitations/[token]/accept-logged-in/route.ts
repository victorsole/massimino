import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { prisma } from '@/core/database';
import { joinCoach } from '@/services/coaching/join_coach';
import { transferPendingTeamMemberships } from '@/services/teams/pending_members';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { token } = await params;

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

    // Get user to verify email
    const user = await prisma.users.findUnique({
      where: { id: session.user.id },
    });

    if (!user || user.email?.toLowerCase() !== invitation.athleteEmail.toLowerCase()) {
      return NextResponse.json(
        { error: 'Email mismatch - invitation sent to different email' },
        { status: 400 }
      );
    }

    await prisma.$transaction((tx) => joinCoach(tx, invitation, user));

    // Transfer pending team memberships
    await transferPendingTeamMemberships(invitation.id, user.id);

    return NextResponse.json({
      success: true,
      message: 'Invitation accepted successfully',
    }, { status: 200 });
  } catch (error) {
    console.error('Error accepting invitation:', error);
    return NextResponse.json(
      { error: 'Failed to accept invitation' },
      { status: 500 }
    );
  }
}
