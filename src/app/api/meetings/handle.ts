import { fail } from '@/lib/api'
import { MeetingError } from '@/services/meetings/meetings'
import { ZodError } from 'zod'

/** Turn what went wrong into an answer the page can show. */
export function meetingFailure(error: unknown) {
  if (error instanceof MeetingError) {
    const code = { 400: 'VALIDATION_ERROR', 403: 'FORBIDDEN', 404: 'NOT_FOUND' } as const
    return fail(code[error.status], error.message, error.status)
  }
  if (error instanceof ZodError) {
    return fail('VALIDATION_ERROR', error.issues[0]?.message ?? 'Please check the form.', 400)
  }
  console.error('Meetings:', error)
  return fail('INTERNAL', 'Something went wrong. Please try again.', 500)
}
