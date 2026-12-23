// src/lib/notifications/training-notifications.ts
import { prisma } from '@/core/database';
import { tell } from '@/services/notifications/tell';

/**
 * Notify athlete when trainer creates a new session
 */
export async function notifySessionCreated(sessionId: string, athleteId: string, trainerId: string) {
  try {
    const [session, trainer] = await Promise.all([
      prisma.workout_sessions.findUnique({
        where: { id: sessionId },
        select: { title: true },
      }),
      prisma.users.findUnique({
        where: { id: trainerId },
        select: { name: true },
      }),
    ]);

    if (!session || !trainer) return;

    await tell({
      userId: athleteId,
      title: 'New Workout Session',
      body: `${trainer.name} created a new session: ${session.title}`,
      type: 'SESSION_INVITE',
      data: { page: `/athlete/session/${sessionId}`, aboutUserId: trainerId },
    });
  } catch (error) {
    console.error('Error notifying session created:', error);
  }
}

/**
 * Notify athlete when trainer updates a session
 */
export async function notifySessionUpdated(sessionId: string, athleteId: string, trainerId: string, updateType: string) {
  if (athleteId === trainerId) return;
  try {
    const [session, trainer] = await Promise.all([
      prisma.workout_sessions.findUnique({
        where: { id: sessionId },
        select: { title: true },
      }),
      prisma.users.findUnique({
        where: { id: trainerId },
        select: { name: true },
      }),
    ]);

    if (!session || !trainer) return;

    const updateMessages: Record<string, string> = {
      exercise_added: 'added exercises to',
      exercise_removed: 'removed exercises from',
      goal_added: 'added goals to',
      media_added: 'added media to',
      general: 'updated',
    };

    const message = updateMessages[updateType] || updateMessages.general;

    // A coach plans one exercise after another: that is one piece of news, not ten
    const page = `/athlete/session/${sessionId}`;
    const { count } = await prisma.push_notifications.updateMany({
      where: { userId: athleteId, type: 'SESSION_INVITE', readAt: null, data: { path: ['page'], equals: page }, createdAt: { gte: new Date(Date.now() - 3600_000) } },
      data: { createdAt: new Date() },
    });
    if (count > 0) return;

    await tell({
      userId: athleteId,
      title: 'Session Updated',
      body: `${trainer.name} ${message} ${session.title}`,
      type: 'SESSION_INVITE',
      data: { page: `/athlete/session/${sessionId}`, aboutUserId: trainerId },
    });
  } catch (error) {
    console.error('Error notifying session updated:', error);
  }
}

/**
 * Notify trainer when athlete completes a session
 */
export async function notifySessionCompleted(sessionId: string, athleteId: string, trainerId: string) {
  try {
    const [session, athlete] = await Promise.all([
      prisma.workout_sessions.findUnique({
        where: { id: sessionId },
        select: { title: true },
      }),
      prisma.users.findUnique({
        where: { id: athleteId },
        select: { name: true },
      }),
    ]);

    if (!session || !athlete) return;

    await tell({
      userId: trainerId,
      title: 'Session Completed',
      body: `${athlete.name} completed ${session.title}`,
      type: 'PROGRESS_UPDATE',
      data: { page: `/trainer/athlete/${athleteId}/session/${sessionId}`, aboutUserId: athleteId },
    });
  } catch (error) {
    console.error('Error notifying session completed:', error);
  }
}

/**
 * Notify when a new comment is added to a session
 */
export async function notifyCommentAdded(sessionId: string, commentAuthorId: string, recipientId: string) {
  try {
    const [session, author] = await Promise.all([
      prisma.workout_sessions.findUnique({
        where: { id: sessionId },
        select: { title: true, userId: true },
      }),
      prisma.users.findUnique({
        where: { id: commentAuthorId },
        select: { name: true, role: true },
      }),
    ]);

    if (!session || !author) return;

    const page = session.userId === recipientId ? `/athlete/session/${sessionId}` : `/trainer/athlete/${session.userId}/session/${sessionId}`;
    const authorRole = author.role === 'TRAINER' ? 'Your trainer' : 'Your athlete';

    await tell({
      userId: recipientId,
      title: 'New Comment',
      body: `${authorRole} ${author.name} commented on ${session.title}`,
      type: 'MESSAGE',
      data: { page, aboutUserId: commentAuthorId },
    });
  } catch (error) {
    console.error('Error notifying comment added:', error);
  }
}

/**
 * Notify athlete when exercises are modified in their session
 */
export async function notifyExercisesModified(sessionId: string, athleteId: string, trainerId: string, action: 'added' | 'removed') {
  try {
    await notifySessionUpdated(
      sessionId,
      athleteId,
      trainerId,
      action === 'added' ? 'exercise_added' : 'exercise_removed'
    );
  } catch (error) {
    console.error('Error notifying exercises modified:', error);
  }
}
