import { NextResponse } from 'next/server'
import { prisma } from '@/core/database'
import { fail, withAuth } from '@/lib/api'
import { parseCredentials } from '@/services/trainer/credentials'
import { privateUploadUrl } from '@/services/storage/uploads'

export const dynamic = 'force-dynamic'

/** Opens a certificate. Only its owner and administrators may. */
export const GET = withAuth<{ userId: string; index: string }>(async ({ session }, _req, { params }) => {
  if (session.user.id !== params.userId && session.user.role !== 'ADMIN') {
    return fail('FORBIDDEN', 'You cannot open this document', 403)
  }
  const user = await prisma.users.findUnique({
    where: { id: params.userId },
    select: { trainerCredentials: true },
  })
  const filePath = parseCredentials(user?.trainerCredentials)[Number(params.index)]?.filePath
  const url = filePath ? await privateUploadUrl(filePath).catch(() => null) : null
  return url ? NextResponse.redirect(url) : fail('NOT_FOUND', 'Document not found', 404)
})
