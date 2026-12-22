import type { ViolationType } from '@prisma/client'

/** What people can report, in the order shown. */
export const REPORT_REASONS: Record<ViolationType, string> = {
  HARASSMENT: 'Harassment or bullying',
  INAPPROPRIATE_CONTENT: 'Sexual or inappropriate content',
  THREAT: 'Threats or danger to someone',
  HATE_SPEECH: 'Hate speech',
  SPAM: 'Spam or a scam',
  IMPERSONATION: 'Pretends to be someone else',
  PRIVACY_VIOLATION: 'Shares private information',
  OFF_TOPIC: 'Something else',
}
