'use server'

import crypto from 'crypto'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/core'
import { prisma } from '@/core/database'
import type { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'

interface SaveAssessmentData {
  clientId: string
  type: string
  data: Record<string, unknown>
  status: 'draft' | 'complete'
}

/**
 * Assessments hold health data. Only the athlete's own coach may read or write them,
 * and the coach is always the signed-in user, never an id sent by the browser.
 */
async function requireCoachOf(clientId: string): Promise<string> {
  const session = await getServerSession(authOptions)
  const coachId = session?.user?.id
  const role = session?.user?.role
  if (!coachId || (role !== 'TRAINER' && role !== 'ADMIN')) throw new Error('Unauthorized')
  const link = await prisma.trainer_clients.findFirst({
    where: { clientId, status: 'ACTIVE', trainer_profiles: { userId: coachId } },
    select: { id: true },
  })
  if (!link) throw new Error('Unauthorized')
  return coachId
}

export async function saveAssessment({ clientId, type, data, status }: SaveAssessmentData) {
  try {
    if (!clientId || !type) return { success: false as const, error: 'Missing required fields' }
    const trainerId = await requireCoachOf(clientId)
    const existing = await prisma.assessments.findFirst({
      where: { trainerId, clientId, type },
      select: { id: true, status: true },
    })
    const content = { data: data as Prisma.InputJsonObject, updatedAt: new Date() }
    const saved = existing
      ? await prisma.assessments.update({
          where: { id: existing.id },
          // Autosave keeps sending 'draft'; it must not reopen a finished assessment
          data: { ...content, status: existing.status === 'complete' ? 'complete' : status },
          select: { id: true },
        })
      : await prisma.assessments.create({
          data: { id: crypto.randomUUID(), trainerId, clientId, type, status, ...content },
          select: { id: true },
        })
    revalidatePath('/assessments')
    return { success: true as const, data: saved }
  } catch (error) {
    console.error('Error saving assessment:', error)
    return { success: false as const, error: 'Failed to save assessment' }
  }
}

export async function loadAssessment(clientId: string, type: string) {
  try {
    const trainerId = await requireCoachOf(clientId)
    const assessment = await prisma.assessments.findFirst({ where: { trainerId, clientId, type } })
    return { success: true as const, data: assessment }
  } catch (error) {
    console.error('Error loading assessment:', error)
    return { success: false as const, error: 'Failed to load assessment' }
  }
}
