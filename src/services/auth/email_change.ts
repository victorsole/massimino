import crypto from 'crypto'
import { prisma } from '@/core/database'

/**
 * Changing the address of an account. The new address must prove it receives mail
 * first: the email decides who can reset the password and who is an administrator.
 * Tokens are stored hashed in `verificationtokens`, like password resets.
 */
const PREFIX = 'email-change:'
export const EMAIL_CHANGE_TTL_MINUTES = 60

const hash = (token: string) => crypto.createHash('sha256').update(token).digest('hex')

export async function createEmailChangeToken(userId: string, newEmail: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('hex')
  await prisma.verificationtokens.deleteMany({ where: { identifier: { startsWith: `${PREFIX}${userId}:` } } })
  await prisma.verificationtokens.create({
    data: {
      identifier: `${PREFIX}${userId}:${newEmail}`,
      token: hash(token),
      expires: new Date(Date.now() + EMAIL_CHANGE_TTL_MINUTES * 60 * 1000),
    },
  })
  return token
}

export type EmailChangeResult = 'ok' | 'invalid' | 'expired' | 'taken'

export async function confirmEmailChange(token: string): Promise<EmailChangeResult> {
  const record = await prisma.verificationtokens.findUnique({ where: { token: hash(token) } })
  if (!record?.identifier.startsWith(PREFIX)) return 'invalid'
  await prisma.verificationtokens.deleteMany({ where: { identifier: record.identifier } })
  if (record.expires < new Date()) return 'expired'

  const [userId, ...rest] = record.identifier.slice(PREFIX.length).split(':')
  const email = rest.join(':')
  const taken = await prisma.users.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, id: { not: userId! } },
    select: { id: true },
  })
  if (taken) return 'taken'
  await prisma.users.update({
    where: { id: userId! },
    data: { email, emailVerified: new Date(), updatedAt: new Date() },
    select: { id: true },
  })
  return 'ok'
}
