import { listMeetings } from '@/services/meetings/meetings'
// src/services/account/account_data.ts
// GDPR: data export (Art. 20) and account erasure (Art. 17).
//
// Erasure anonymises instead of deleting the users row: about a hundred
// relations point at users, and anonymous training data (sets, sessions) is
// no longer personal data once nothing identifies its owner.

import { deleteUserUploads } from '@/services/storage/uploads'
import crypto from 'crypto'
import { listBlocked } from '@/services/safety/blocks'
import { Prisma } from '@prisma/client'
import { prisma } from '@/core/database'
import { watchProfile } from '@/services/search/page_news'

export const DELETION_GRACE_DAYS = 30
const DELETION_PREFIX = 'account-deletion:'
// Exercise-library media imported under a user id; not that user's personal data
const LIBRARY_MEDIA_PROVIDERS = ['exercisedb']
const personalMedia = (userId: string) => ({ userId, provider: { notIn: LIBRARY_MEDIA_PROVIDERS } })

// Fields a user may see about themselves; excludes the password hash and
// provider ids, and onboardingCompleted (in the schema but not the database).
const PROFILE_FIELDS = {
  id: true, email: true, name: true, surname: true, nickname: true, image: true,
  massiminoUsername: true, emailVerified: true, createdAt: true, lastLoginAt: true,
  city: true, state: true, country: true, showLocation: true, locationVisibility: true,
  profileVisibility: true, showRealName: true, acceptDMs: true, onlyTrainerDMs: true,
  allowWorkoutSharing: true, shareWeightsPublicly: true, enableDiscovery: true,
  instagramUrl: true, tiktokUrl: true, facebookUrl: true, youtubeUrl: true, linkedinUrl: true,
  spotifyUrl: true, showSocialMedia: true, fitnessGoals: true, experienceLevel: true,
  preferredWorkoutTypes: true, availableWorkoutDays: true, preferredWorkoutDuration: true,
  trainerVerified: true, trainerBio: true, trainerCredentials: true,
} as const

export async function exportAccountData(userId: string) {
  const [profile, workoutSessions, workoutSets, nutritionLogs, nutritionPlans, bodyMetrics,
    habitLogs, programmes, aiChats, media, meetings, assessments, progressMetrics, personalRecords, messages, blocked, reports] = await Promise.all([
    prisma.users.findUnique({ where: { id: userId }, select: PROFILE_FIELDS }),
    prisma.workout_sessions.findMany({ where: { userId } }),
    prisma.workout_log_entries.findMany({ where: { userId } }),
    prisma.nutrition_logs.findMany({ where: { userId } }),
    prisma.nutrition_plans.findMany({ where: { userId } }),
    prisma.health_data.findMany({ where: { userId } }),
    prisma.habit_logs.findMany({ where: { userId } }),
    prisma.program_subscriptions.findMany({ where: { userId } }),
    prisma.ai_chat_sessions.findMany({ where: { userId }, include: { ai_chat_messages: true } }),
    prisma.exercise_media.findMany({ where: personalMedia(userId) }),
    listMeetings(userId),
    prisma.assessments.findMany({ where: { clientId: userId } }),
    prisma.progress_metrics.findMany({ where: { userId } }),
    prisma.personal_records.findMany({ where: { userId } }),
    prisma.chat_messages.findMany({ where: { senderId: userId } }),
    listBlocked(userId),
    prisma.safety_reports.findMany({
      where: { reporterId: userId },
      select: { violationType: true, description: true, evidence: true, status: true, createdAt: true },
    }),
  ])
  return {
    exportedAt: new Date().toISOString(),
    notice: 'Your personal data held by Massimino (Beresol BV). Questions: hello@beresol.eu',
    profile,
    workoutSessions,
    workoutSets,
    nutritionLogs,
    nutritionPlans,
    bodyMetrics,
    habitLogs,
    programmes,
    aiChats,
    media,
    meetings,
    assessments,
    progressMetrics,
    personalRecords,
    messages,
    blocked,
    reports,
  }
}

/** Block sign-in now and schedule erasure after the grace period. Returns the erasure date. */
export async function requestAccountDeletion(userId: string): Promise<Date> {
  const eraseAt = new Date(Date.now() + DELETION_GRACE_DAYS * 24 * 60 * 60 * 1000)
  const identifier = `${DELETION_PREFIX}${userId}`
  const tell = await watchProfile(userId)
  await prisma.$transaction([
    prisma.verificationtokens.deleteMany({ where: { identifier } }),
    prisma.verificationtokens.create({
      data: { identifier, token: crypto.randomBytes(32).toString('hex'), expires: eraseAt },
    }),
    // Suspended with an end date far in the future: blocks password and social sign-in
    prisma.users.update({
      where: { id: userId },
      data: { status: 'SUSPENDED', suspendedUntil: new Date('2100-01-01T00:00:00Z'), updatedAt: new Date() },
      select: { id: true },
    }),
    prisma.sessions.deleteMany({ where: { userId } }),
    prisma.api_keys.deleteMany({ where: { userId } }),
  ])
  tell()
  return eraseAt
}

/** Irreversibly remove personal data and anonymise the account. */
export async function eraseAccount(userId: string): Promise<void> {
  const now = new Date()
  const { email } = await prisma.users.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
  await deleteUserUploads(userId)
  const rooms = await prisma.chat_room_participants.findMany({ where: { userId }, select: { roomId: true } })
  await prisma.$transaction([
    prisma.ai_chat_sessions.deleteMany({ where: { userId } }),
    prisma.health_data.deleteMany({ where: { userId } }),
    prisma.nutrition_logs.deleteMany({ where: { userId } }),
    prisma.nutrition_plans.deleteMany({ where: { userId } }),
    prisma.habit_logs.deleteMany({ where: { userId } }),
    prisma.exercise_media.deleteMany({ where: personalMedia(userId) }),
    prisma.push_notifications.deleteMany({ where: { userId } }),
    // Other people's notifications that quote their messages or name them
    ...rooms.map(({ roomId }) => prisma.push_notifications.deleteMany({ where: { data: { path: ['roomId'], equals: roomId } } })),
    prisma.push_notifications.deleteMany({ where: { data: { path: ['aboutUserId'], equals: userId } } }),
    prisma.trainer_points.updateMany({
      where: { metadata: { path: ['aboutUserId'], equals: userId } },
      data: { description: 'An athlete joined Massimino through your invitation' },
    }),
    prisma.chat_messages.deleteMany({ where: { senderId: userId } }),
    prisma.email_verification_tokens.deleteMany({ where: { userId } }),
    prisma.accounts.deleteMany({ where: { userId } }),
    prisma.sessions.deleteMany({ where: { userId } }),
    prisma.user_blocks.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } }),
    prisma.verificationtokens.deleteMany({
      where: { OR: [{ identifier: { endsWith: `:${userId}` } }, { identifier: { startsWith: `email-change:${userId}:` } }] },
    }),
    // Health notes and photos, also those a coach made about this person
    prisma.workout_sessions.updateMany({ where: { userId }, data: { assessmentId: null, notes: null, sessionNotes: null, location: null, athleteInvitationEmail: null } }),
    prisma.assessments.deleteMany({ where: { clientId: userId } }),
    prisma.progress_metrics.deleteMany({ where: { userId } }),
    prisma.progress_reports.deleteMany({ where: { clientId: userId } }),
    prisma.trainer_clients.updateMany({
      where: { clientId: userId },
      data: { status: 'INACTIVE', endDate: now, notes: null, goals: [], emergencyContact: Prisma.DbNull, medicalConditions: [], preferences: Prisma.DbNull },
    }),
    prisma.appointments.updateMany({
      where: { clientId: userId },
      data: { description: null, trainerNotes: null, clientNotes: null, feedback: null, location: null, meetingLink: null },
    }),
    // The training history stays, without anything they or their coach wrote
    prisma.workout_log_entries.updateMany({
      where: { userId },
      data: { userComments: null, coachFeedback: null, instructionalVideoUrl: null, instagramUrl: null, tiktokUrl: null },
    }),
    prisma.personal_records.updateMany({ where: { userId }, data: { notes: null } }),
    // Everything they wrote to others
    prisma.workout_entry_comments.deleteMany({ where: { userId } }),
    prisma.workout_session_comments.deleteMany({ where: { userId } }),
    prisma.comments.deleteMany({ where: { authorId: userId } }),
    prisma.team_workout_comments.deleteMany({ where: { userId } }),
    prisma.team_message_replies.deleteMany({ where: { userId } }),
    prisma.team_messages.deleteMany({ where: { userId } }),
    prisma.team_applications.deleteMany({ where: { userId } }),
    prisma.coaching_requests.deleteMany({ where: { athleteId: userId } }),
    prisma.team_members.deleteMany({ where: { userId } }),
    // Their address in invitations, applications and feedback
    prisma.athlete_invitations.updateMany({
      where: { athleteEmail: { equals: email, mode: 'insensitive' } },
      data: { athleteEmail: `deleted-${userId}@deleted.invalid`, athleteName: null, message: null },
    }),
    prisma.team_invites.deleteMany({ where: { email: { equals: email, mode: 'insensitive' } } }),
    prisma.invitations.deleteMany({ where: { email: { equals: email, mode: 'insensitive' } } }),
    prisma.athlete_applications.deleteMany({ where: { email: { equals: email, mode: 'insensitive' } } }),
    prisma.feedback_entries.updateMany({
      where: { OR: [{ userId }, { email: { equals: email, mode: 'insensitive' } }] },
      data: { email: null, userAgent: null, context: Prisma.DbNull },
    }),
    prisma.trainer_profiles.updateMany({
      where: { userId },
      data: { businessName: null, businessDescription: null, taxId: null, businessAddress: Prisma.DbNull },
    }),
    // Keys and devices must stop working
    prisma.api_keys.deleteMany({ where: { userId } }),
    prisma.device_tokens.deleteMany({ where: { userId } }),
    prisma.live_session_participants.deleteMany({ where: { userId } }),
    prisma.live_workout_sessions.deleteMany({ where: { trainerId: userId } }),
    prisma.users.update({
      where: { id: userId },
      data: {
        email: `deleted-${userId}@deleted.invalid`,
        name: null, surname: null, nickname: null, image: null, password: null,
        googleId: null, linkedinId: null, facebookId: null, emailVerified: null,
        massiminoUsername: null, trainerBio: null, trainerCredentials: null,
        instagramUrl: null, tiktokUrl: null, facebookUrl: null, youtubeUrl: null, linkedinUrl: null,
        spotifyUrl: null, backgroundImage: null, customBackgroundUrl: null,
        city: null, state: null, country: null, latitude: null, longitude: null,
        fitnessGoals: [], preferredWorkoutTypes: [], availableWorkoutDays: [],
        profileVisibility: 'PRIVATE', showSocialMedia: false, showLocation: false,
        enableDiscovery: false, acceptDMs: false, allowWorkoutSharing: false,
        status: 'BANNED', suspendedUntil: null, updatedAt: now,
      },
      select: { id: true },
    }),
  ])
}

/** Erase every account whose grace period has ended. Returns how many were erased. */
export async function purgeDueAccountDeletions(): Promise<number> {
  const due = await prisma.verificationtokens.findMany({
    where: { identifier: { startsWith: DELETION_PREFIX }, expires: { lte: new Date() } },
    select: { identifier: true },
  })
  let erased = 0
  for (const { identifier } of due) {
    const userId = identifier.slice(DELETION_PREFIX.length)
    try {
      await eraseAccount(userId)
      erased++
    } catch (error) {
      console.error('Account erasure failed for', userId, error)
    }
  }
  return erased
}
