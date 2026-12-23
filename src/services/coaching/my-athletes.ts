import { prisma } from '@/core/database';
import { nanoid } from 'nanoid';
import type { Prisma } from '@prisma/client';
import { becomeTrainer } from '@/services/trainer/become_trainer';
import { linkAthlete } from './link_athlete';
import { sendEmail } from '@/services/email/email_service';
import { appUrl } from '@/lib/app-url';
import { escapeHtml } from '@/lib/escape-html';
import { blockedIds, isBlocked } from '@/services/safety/blocks';
import { tell } from '@/services/notifications/tell';

export interface AthleteInvitation {
  id: string;
  trainerId: string;
  athleteEmail: string;
  athleteName: string | null;
  token: string;
  status: string;
  sentAt: Date;
  acceptedAt: Date | null;
  expiresAt: Date;
  message: string | null;
}

export interface CoachingRequest {
  id: string;
  athleteId: string;
  trainerId: string;
  status: string;
  requestedAt: Date;
  respondedAt: Date | null;
  message: string | null;
  trainerNotes: string | null;
  athlete: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
    massiminoUsername: string | null;
  };
}

export interface TrainerClient {
  id: string;
  trainerId: string;
  clientId: string;
  status: string;
  startDate: Date;
  goals: string[];
  notes: string | null;
  lastSessionDate: Date | null;
  sessionsRemaining: number;
  source: string | null;
  client: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
    massiminoUsername: string | null;
  };
  recentWorkouts?: any[];
  upcomingAppointments?: any[];
}

export interface MyAthletesData {
  withProfile: TrainerClient[];
  withoutProfile: AthleteInvitation[];
  pendingRequests: CoachingRequest[];
}

/**
 * Get all athletes (with profile, without profile, and pending requests)
 */
export async function getMyAthletes(trainerId: string): Promise<MyAthletesData> {
  // Get trainer profile ID
  const trainerProfile = await prisma.trainer_profiles.findFirst({
    where: { userId: trainerId },
  });

  // An administrator who never coached has no trainer profile, so no athletes either
  if (!trainerProfile) {
    return { withProfile: [], withoutProfile: [], pendingRequests: [] };
  }

  // Get athletes with profiles (existing clients)
  const withProfile = await prisma.trainer_clients.findMany({
    where: {
      clientId: { notIn: [...(await blockedIds(trainerId))] },
      trainerId: trainerProfile.id,
      status: { in: ['ACTIVE', 'INACTIVE', 'PAUSED'] },
    },
    include: {
      users: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          massiminoUsername: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  // Get pending invitations (athletes without profiles)
  const withoutProfile = await prisma.athlete_invitations.findMany({
    where: {
      trainerId,
      status: 'PENDING',
      expiresAt: { gt: new Date() },
    },
    orderBy: {
      sentAt: 'desc',
    },
  });

  // Get pending coaching requests
  const pendingRequests = await prisma.coaching_requests.findMany({
    where: {
      trainerId,
      status: 'PENDING',
    },
    include: {
      athlete: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
          massiminoUsername: true,
        },
      },
    },
    orderBy: {
      requestedAt: 'desc',
    },
  });

  return {
    withProfile: withProfile.map((tc) => ({
      ...tc,
      client: tc.users,
    })),
    withoutProfile,
    pendingRequests,
  };
}

/**
 * Invite an athlete by email
 */
export async function inviteAthlete(
  trainerId: string,
  email: string,
  name?: string,
  message?: string
): Promise<AthleteInvitation> {
  email = email.trim().toLowerCase();

  // Someone with an account can be invited too: they sign in and accept
  const existingUser = await prisma.users.findUnique({
    where: { email },
    select: { id: true, safety_settings: { select: { requireVerifiedTrainers: true } } },
  });

  if (existingUser?.id === trainerId) {
    throw new Error('You cannot invite yourself');
  }

  if (await isBlocked(trainerId, existingUser?.id)) {
    throw new Error('This person does not accept invitations from you');
  }

  const alreadyCoached = existingUser && await prisma.trainer_clients.findFirst({
    where: { clientId: existingUser.id, status: 'ACTIVE', trainer_profiles: { userId: trainerId } },
    select: { id: true },
  });

  if (alreadyCoached) {
    throw new Error('This person is already one of your athletes');
  }

  // Their own setting: "Only accept coaching from verified trainers"
  if (existingUser?.safety_settings?.requireVerifiedTrainers) {
    const me = await prisma.users.findUnique({ where: { id: trainerId }, select: { trainerVerified: true } });
    if (!me?.trainerVerified) throw new Error('This person only accepts coaching from verified trainers');
  }

  // Anyone can be a trainer, and this sends email to people who may not know Massimino
  const today = await prisma.athlete_invitations.count({
    where: { trainerId, sentAt: { gte: new Date(Date.now() - 86_400_000) } },
  });
  if (today >= 30) {
    throw new Error('You can send 30 invitations a day. Please send the others tomorrow.');
  }

  // The athlete is linked to the coach's trainer profile when they accept, so it must exist
  await prisma.$transaction((tx) => becomeTrainer(tx, trainerId));

  // Check if invitation already exists
  const existingInvitation = await prisma.athlete_invitations.findFirst({
    where: {
      trainerId,
      athleteEmail: email,
      status: 'PENDING',
    },
  });

  if (existingInvitation) {
    throw new Error('Invitation already sent to this email');
  }

  // Generate token
  const token = nanoid(32);

  // Create expiration date (30 days from now)
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  // Create invitation
  const invitation = await prisma.athlete_invitations.create({
    data: {
      trainerId,
      athleteEmail: email,
      athleteName: name || null,
      token,
      status: 'PENDING',
      expiresAt,
      message: message || null,
    },
  });

  // Get trainer info
  const trainer = await prisma.users.findUnique({
    where: { id: trainerId },
    select: { name: true, email: true },
  });

  // Send email via Resend
  try {
    const sent = await sendEmail({
      to: email,
      subject: `${trainer?.name || 'Your coach'} invited you to Massimino`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #254967; color: white; padding: 20px; text-align: center; }
            .content { padding: 30px; background: #f9f9f9; }
            .button { display: inline-block; padding: 12px 30px; background: #254967; color: white !important; text-decoration: none; border-radius: 5px; margin: 20px 0; }
            .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Welcome to Massimino</h1>
            </div>
            <div class="content">
              <p>Dear athlete,</p>
              <p>Your coach <strong>${escapeHtml(trainer?.name || 'Your trainer')}</strong> has invited you to join them on Massimino.</p>
              ${message ? `<p><em>"${escapeHtml(message)}"</em></p>` : ''}
              <p>Click here to discover the workout log they have created for you:</p>
              <p style="text-align: center;">
                <a href="${appUrl()}/accept-invitation/${token}" class="button">
                  Join Massimino
                </a>
              </p>
              <p>Massimino is a safety-first fitness platform where everybody can have their own profile, discover new exercises, make friends, be part of teams, use our integrated AI called Massichat, and much more!</p>
            </div>
            <div class="footer">
              <p>
                <a href="${appUrl()}/feedback">Give Us Your Feedback</a>
              </p>
              <p>We look forward to working out with you!</p>
              <p>Massimino Team</p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
    if (!sent.success) throw new Error(sent.error);
  } catch (error) {
    console.error('Failed to send invitation email:', error);
    // Delete the invitation since email failed
    await prisma.athlete_invitations.delete({
      where: { id: invitation.id },
    });
    throw new Error('Failed to send invitation email. Please verify the email address and try again.');
  }

  return invitation;
}

/**
 * Accept a coaching request
 */
export async function acceptCoachingRequest(
  requestId: string,
  trainerId: string,
  notes?: string
): Promise<TrainerClient> {
  // Get the request
  const request = await prisma.coaching_requests.findUnique({
    where: { id: requestId },
    include: {
      athlete: true,
    },
  });

  if (!request) {
    throw new Error('Coaching request not found');
  }

  if (request.trainerId !== trainerId) {
    throw new Error('Unauthorized');
  }

  if (request.status !== 'PENDING') {
    throw new Error('Request already processed');
  }

  const trainerClient = await prisma.$transaction(async (tx) => {
    // Two clicks, or two open windows: only the first one counts
    const { count } = await tx.coaching_requests.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: { status: 'ACCEPTED', respondedAt: new Date(), trainerNotes: notes || null },
    });
    if (count === 0) throw new Error('Request already processed');

    await becomeTrainer(tx, trainerId);
    const profile = await tx.trainer_profiles.findUniqueOrThrow({
      where: { userId: trainerId },
      select: { id: true, users: { select: { name: true } } },
    });
    await linkAthlete(tx, profile.id, request.athleteId, {
      source: 'REQUEST',
      notes: notes || `Accepted coaching request from ${request.athlete.name}`,
    });
    await tellAbout(tx, request.athleteId, 'You have a coach', `${profile.users.name || 'Your coach'} accepted your request. You can write to each other now.`, trainerId);
    return tx.trainer_clients.findUniqueOrThrow({
      where: { trainerId_clientId: { trainerId: profile.id, clientId: request.athleteId } },
      include: {
        users: { select: { id: true, name: true, email: true, image: true, massiminoUsername: true } },
      },
    });
  });

  return {
    ...trainerClient,
    client: trainerClient.users,
  };
}

/** A line in someone's notifications, about another person (so it goes when that account goes). */
function tellAbout(tx: Prisma.TransactionClient, userId: string, title: string, body: string, aboutUserId: string, page?: string) {
  return tell({ userId, title, body, data: { aboutUserId, ...(page && { page }) } }, tx);
}

/**
 * Decline a coaching request
 */
export async function declineCoachingRequest(
  requestId: string,
  trainerId: string,
  reason?: string
): Promise<void> {
  const request = await prisma.coaching_requests.findUnique({
    where: { id: requestId },
  });

  if (!request) {
    throw new Error('Coaching request not found');
  }

  if (request.trainerId !== trainerId) {
    throw new Error('Unauthorized');
  }

  if (request.status !== 'PENDING') {
    throw new Error('Request already processed');
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.coaching_requests.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: { status: 'DECLINED', respondedAt: new Date(), trainerNotes: reason || null },
    });
    if (count === 0) throw new Error('Request already processed');
    const trainer = await tx.users.findUnique({ where: { id: trainerId }, select: { name: true } });
    await tellAbout(tx, request.athleteId, 'About your coaching request', `${trainer?.name || 'The coach'} cannot take you on right now.`, trainerId, '/massiminos');
  });
}

/**
 * Request coaching from a trainer (athlete side)
 */
export async function requestCoaching(
  athleteId: string,
  trainerId: string,
  message?: string
): Promise<CoachingRequest> {
  if (athleteId === trainerId) throw new Error('You cannot coach yourself');

  const pair = { athleteId, trainerId };
  const [trainer, link, existing, today] = await Promise.all([
    prisma.users.findFirst({
      where: { id: trainerId, status: 'ACTIVE', role: { in: ['TRAINER', 'ADMIN'] }, trainer_profiles: { isNot: null } },
      select: { email: true, name: true },
    }),
    prisma.trainer_clients.findFirst({
      where: { clientId: athleteId, status: 'ACTIVE', trainer_profiles: { userId: trainerId } },
      select: { id: true },
    }),
    prisma.coaching_requests.findUnique({ where: { athleteId_trainerId: pair } }),
    prisma.coaching_requests.count({ where: { athleteId, requestedAt: { gte: new Date(Date.now() - 86_400_000) } } }),
  ]);

  if (!trainer || (await isBlocked(athleteId, trainerId))) throw new Error('This trainer is not available');
  if (link) throw new Error('You are already being coached by this trainer');
  if (existing?.status === 'PENDING') throw new Error('You already have a pending request with this trainer');
  // A "no" stands for a month
  if (existing?.status === 'DECLINED' && existing.respondedAt && existing.respondedAt.getTime() > Date.now() - 30 * 86_400_000) {
    throw new Error('This trainer cannot take you on right now. You can ask again in a month.');
  }
  if (today >= 10) throw new Error('You have sent many requests today. Please try again tomorrow.');

  const text = typeof message === 'string' && message.trim() ? message.trim().slice(0, 1000) : null;
  const request = await prisma.$transaction(async (tx) => {
    const saved = await tx.coaching_requests.upsert({
      where: { athleteId_trainerId: pair },
      create: { ...pair, status: 'PENDING', message: text },
      update: { status: 'PENDING', message: text, requestedAt: new Date(), respondedAt: null, trainerNotes: null },
      include: {
        athlete: { select: { id: true, name: true, email: true, image: true, massiminoUsername: true } },
      },
    });
    await tellAbout(tx, trainerId, 'New coaching request', `${saved.athlete.name || 'Someone'} would like you to be their coach.`, athleteId, '/my-athletes');
    return saved;
  });

  const sent = await sendEmail({
    to: trainer.email,
    subject: 'New coaching request on Massimino',
    text:
      `Hello${trainer.name ? ` ${trainer.name}` : ''},\n\n` +
      `${request.athlete.name || 'Someone'} would like you to be their coach.` +
      (text ? `\n\nTheir message: ${text}` : '') +
      `\n\nAccept or decline here:\n${appUrl()}/my-athletes\n\nMassimino`,
  });
  if (!sent.success) console.error('Coaching request email not sent:', sent.error);

  return request;
}

/**
 * Get athlete's recent workouts
 */
export async function getAthleteWorkouts(
  athleteId: string,
  trainerId: string,
  limit: number = 10
): Promise<any[]> {
  // Verify trainer-client relationship
  const trainerProfile = await prisma.trainer_profiles.findFirst({
    where: { userId: trainerId },
  });

  if (!trainerProfile) {
    throw new Error('Trainer profile not found');
  }

  const relationship = await prisma.trainer_clients.findFirst({
    where: {
      trainerId: trainerProfile.id,
      clientId: athleteId,
      status: 'ACTIVE',
    },
  });

  if (!relationship) {
    throw new Error('Not authorized to view this athlete\'s workouts');
  }

  // Get recent workouts
  const workouts = await prisma.workout_sessions.findMany({
    where: {
      userId: athleteId,
    },
    orderBy: {
      startTime: 'desc',
    },
    take: limit,
    include: {
      workout_log_entries: {
        include: {
          exercises: {
            select: {
              name: true,
              muscleGroups: true,
            },
          },
        },
      },
    },
  });

  return workouts;
}

/**
 * Get athlete's progress summary
 */
export async function getAthleteProgress(
  athleteId: string,
  trainerId: string
): Promise<any> {
  // Verify trainer-client relationship
  const trainerProfile = await prisma.trainer_profiles.findFirst({
    where: { userId: trainerId },
  });

  if (!trainerProfile) {
    throw new Error('Trainer profile not found');
  }

  const relationship = await prisma.trainer_clients.findFirst({
    where: {
      trainerId: trainerProfile.id,
      clientId: athleteId,
      status: 'ACTIVE',
    },
  });

  if (!relationship) {
    throw new Error('Not authorized to view this athlete\'s progress');
  }

  // Get workout count (last 30 days)
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const workoutCount = await prisma.workout_sessions.count({
    where: {
      userId: athleteId,
      startTime: { gte: thirtyDaysAgo },
    },
  });

  // Get total exercises logged
  const totalExercises = await prisma.workout_log_entries.count({
    where: {
      userId: athleteId,
    },
  });

  // Get personal records
  const personalRecords = await prisma.personal_records.findMany({
    where: {
      userId: athleteId,
    },
    orderBy: {
      achievedAt: 'desc',
    },
    take: 5,
    include: {
      exercises: {
        select: {
          name: true,
          hasMedia: true,
          mediaCount: true,
        },
      },
    },
  });

  // Get program subscription
  const programSubscription = await prisma.program_subscriptions.findFirst({
    where: {
      userId: athleteId,
      isActive: true,
    },
    include: {
      program_templates: {
        select: {
          name: true,
          difficulty: true,
        },
      },
    },
  });

  return {
    workoutCount30Days: workoutCount,
    totalExercises,
    personalRecords,
    currentProgram: programSubscription,
    lastWorkoutDate: relationship.lastSessionDate,
  };
}

/**
 * Cancel an invitation
 */
export async function cancelInvitation(
  invitationId: string,
  trainerId: string
): Promise<void> {
  const invitation = await prisma.athlete_invitations.findUnique({
    where: { id: invitationId },
  });

  if (!invitation) {
    throw new Error('Invitation not found');
  }

  if (invitation.trainerId !== trainerId) {
    throw new Error('Unauthorized');
  }

  await prisma.athlete_invitations.update({
    where: { id: invitationId },
    data: {
      status: 'CANCELLED',
    },
  });
}

/**
 * Resend an invitation
 */
export async function resendInvitation(
  invitationId: string,
  trainerId: string
): Promise<void> {
  const invitation = await prisma.athlete_invitations.findUnique({
    where: { id: invitationId },
  });

  if (!invitation) {
    throw new Error('Invitation not found');
  }

  if (invitation.trainerId !== trainerId) {
    throw new Error('Unauthorized');
  }

  // Get trainer info
  const trainer = await prisma.users.findUnique({
    where: { id: trainerId },
    select: { name: true, email: true },
  });

  // Resend email
  try {
    const sent = await sendEmail({
      to: invitation.athleteEmail,
      subject: `${trainer?.name || 'Your coach'} invited you to Massimino`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #254967; color: white; padding: 20px; text-align: center; }
            .content { padding: 30px; background: #f9f9f9; }
            .button { display: inline-block; padding: 12px 30px; background: #254967; color: white !important; text-decoration: none; border-radius: 5px; margin: 20px 0; }
            .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>Welcome to Massimino</h1>
            </div>
            <div class="content">
              <p>Dear athlete,</p>
              <p>Your coach <strong>${escapeHtml(trainer?.name || 'Your trainer')}</strong> has invited you to join them on Massimino.</p>
              ${invitation.message ? `<p><em>"${escapeHtml(invitation.message)}"</em></p>` : ''}
              <p>Click here to discover the workout log they have created for you:</p>
              <p style="text-align: center;">
                <a href="${appUrl()}/accept-invitation/${invitation.token}" class="button">
                  Join Massimino
                </a>
              </p>
              <p>Massimino is a safety-first fitness platform where everybody can have their own profile, discover new exercises, make friends, be part of teams, use our integrated AI called Massichat, and much more!</p>
            </div>
            <div class="footer">
              <p>
                <a href="${appUrl()}/feedback">Give Us Your Feedback</a>
              </p>
              <p>We look forward to working out with you!</p>
              <p>Massimino Team</p>
            </div>
          </div>
        </body>
        </html>
      `,
    });
    if (!sent.success) throw new Error(sent.error);
  } catch (error) {
    console.error('Failed to resend invitation email:', error);
    throw new Error('Failed to send email');
  }

  // Update sentAt timestamp
  await prisma.athlete_invitations.update({
    where: { id: invitationId },
    data: {
      sentAt: new Date(),
    },
  });
}
