import { z } from 'zod'
import { fail, ok, withAuth } from '@/lib/api'
import { acceptWorkoutProposal, ProposalError } from '@/services/ai/massichat_service'

const bodySchema = z.object({
  /** The workout as the person changed it */
  workoutData: z.object({ title: z.unknown(), description: z.unknown(), items: z.unknown() }).partial().nullish(),
  athleteId: z.string().nullish(),
  sessionId: z.string().nullish(),
})

/** Keep a workout that Massichat proposed: as a routine, or in the session a coach is planning. */
export const POST = withAuth<{ id: string }>(async ({ session }, req, { params }) => {
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) return fail('VALIDATION_ERROR', 'This workout could not be read', 400)
  const { workoutData, athleteId, sessionId } = parsed.data
  try {
    return ok(await acceptWorkoutProposal({
      proposalId: params.id, userId: session.user.id, workout: workoutData ?? null, athleteId: athleteId ?? null, sessionId: sessionId ?? null,
    }))
  } catch (error) {
    if (error instanceof ProposalError) return fail('VALIDATION_ERROR', error.message, 400)
    console.error('Massichat workout could not be saved:', error)
    return fail('INTERNAL', 'The workout could not be saved. Please try again.', 500)
  }
})
