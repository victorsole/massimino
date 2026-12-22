import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/core'
import { z } from 'zod'
import { listExerciseMediaDB, addExerciseMediaDB } from '@/core/database'

export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  const media = await listExerciseMediaDB(params.id, { kind: 'global', ...(session?.user?.id && { userId: session.user.id }) })
  return NextResponse.json(media)
}

// z.url() alone also accepts javascript: links
const httpsUrl = z.string().url().startsWith('https://', 'The link must start with https://')

const createSchema = z.object({
  provider: z.string(),
  url: httpsUrl,
  title: z.string().optional(),
  thumbnailUrl: httpsUrl.optional(),
  visibility: z.string().optional(),
})

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  const created = await addExerciseMediaDB(params.id, parsed.data, { kind: 'global', userId: session.user.id })
  return NextResponse.json({ success: true, media: created })
}
