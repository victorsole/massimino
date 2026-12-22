import crypto from 'crypto'
import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '@/core/database'
import { sendEmail } from '@/services/email/email_service'
import { canMessage } from '@/services/messaging/can_message'
import type { InviteOptions, MeetingReply, MeetingView } from './types'

/**
 * Meetings between coaches and athletes, or with a whole team. Anyone can host one.
 *
 * Stored in live_workout_sessions (trainerId is the host's USER id). The details that
 * have no column, including who was invited, are in sessionData. A row in
 * live_session_participants is an answer: isActive true means joining, false means declined.
 */

const MAX_GUESTS = 50
const DAY = 24 * 60 * 60 * 1000

/** A problem the person can fix; the message is safe to show. */
export class MeetingError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 = 400) {
    super(message)
  }
}

interface MeetingData {
  kind: 'meeting'
  online: boolean
  link: string | null
  place: string | null
  timeZone: string
  invited: string[]
  cancelledAt: string | null
  /** Counts changes, so calendar apps replace the old entry */
  revision: number
}

const isTimeZone = (value: string) => {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const meetingDetailsSchema = z
  .object({
    title: z.string().trim().min(1, 'Please give the meeting a title.').max(120, 'The title is too long.'),
    notes: z.string().trim().max(1000, 'The notes are too long.').default(''),
    startsAt: z.coerce.date({ invalid_type_error: 'Please choose a date and time.' }),
    minutes: z.number().int().min(10, 'The meeting is too short.').max(480, 'The meeting is too long.'),
    online: z.boolean(),
    link: z.string().trim().max(500).default(''),
    place: z.string().trim().max(200).default(''),
    timeZone: z.string().refine(isTimeZone, 'Unknown time zone.'),
  })
  .superRefine((m, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (m.startsAt.getTime() < Date.now()) issue('startsAt', 'Please choose a time in the future.')
    if (m.startsAt.getTime() > Date.now() + 366 * DAY) issue('startsAt', 'Please choose a date within the next year.')
    if (m.online && m.link && !isHttpsUrl(m.link)) issue('link', 'The video link must start with https://')
    if (!m.online && !m.place) issue('place', 'Please say where you will meet.')
  })

export const newMeetingSchema = z.object({
  guestIds: z.array(z.string()).max(MAX_GUESTS, `You can invite up to ${MAX_GUESTS} people.`).default([]),
  teamId: z.string().nullish(),
})

type MeetingDetails = z.infer<typeof meetingDetailsSchema>

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

const PERSON = { id: true, name: true, image: true } as const
const WITH_PEOPLE = {
  users: { select: PERSON },
  live_session_participants: { select: { userId: true, isActive: true } },
} satisfies Prisma.live_workout_sessionsInclude
type Row = Prisma.live_workout_sessionsGetPayload<{ include: typeof WITH_PEOPLE }>

const dataOf = (row: { sessionData: Prisma.JsonValue }) => row.sessionData as unknown as MeetingData
const asJson = (data: MeetingData) => data as unknown as Prisma.InputJsonObject
const endOf = (row: { scheduledAt: Date; duration: number | null }) =>
  new Date(row.scheduledAt.getTime() + (row.duration ?? 60) * 60_000)

function replyOf(row: Row, userId: string): MeetingReply {
  const answer = row.live_session_participants.find((p) => p.userId === userId)
  return answer ? (answer.isActive ? 'joined' : 'declined') : 'pending'
}

function toView(row: Row, viewerId: string, people: Map<string, { id: string; name: string | null; image: string | null }>): MeetingView {
  const data = dataOf(row)
  const isHost = row.trainerId === viewerId
  const myReply = isHost ? null : replyOf(row, viewerId)
  const person = (p?: { id: string; name: string | null; image: string | null }, id = '') => ({
    id: p?.id ?? id,
    name: p?.name ?? 'Massimino member',
    image: p?.image ?? null,
  })
  return {
    id: row.id,
    title: row.name,
    notes: row.description,
    startsAt: row.scheduledAt.toISOString(),
    minutes: row.duration ?? 60,
    online: data.online,
    link: isHost || myReply === 'joined' ? data.link : null,
    place: data.place,
    cancelled: Boolean(data.cancelledAt),
    isHost,
    host: person(row.users),
    myReply,
    invitedCount: data.invited.length,
    joinedCount: data.invited.filter((id) => replyOf(row, id) === 'joined').length,
    guests: isHost ? data.invited.map((id) => ({ ...person(people.get(id), id), reply: replyOf(row, id) })) : null,
  }
}

async function toViews(rows: Row[], viewerId: string): Promise<MeetingView[]> {
  const ids = new Set(rows.filter((r) => r.trainerId === viewerId).flatMap((r) => dataOf(r).invited))
  const people = ids.size
    ? await prisma.users.findMany({ where: { id: { in: [...ids] } }, select: PERSON })
    : []
  const byId = new Map(people.map((p) => [p.id, p]))
  return rows.map((row) => toView(row, viewerId, byId))
}

const isMeeting = { sessionData: { path: ['kind'], equals: 'meeting' } } satisfies Prisma.live_workout_sessionsWhereInput
const invited = (userId: string) =>
  ({ sessionData: { path: ['invited'], array_contains: [userId] } }) satisfies Prisma.live_workout_sessionsWhereInput

/** Meetings someone hosts or is invited to, from 90 days ago onwards, earliest first. */
export async function listMeetings(userId: string): Promise<MeetingView[]> {
  const rows = await prisma.live_workout_sessions.findMany({
    where: {
      AND: [isMeeting, { OR: [{ trainerId: userId }, invited(userId)] }],
      scheduledAt: { gte: new Date(Date.now() - 90 * DAY) },
    },
    include: WITH_PEOPLE,
    orderBy: { scheduledAt: 'asc' },
    take: 300,
  })
  return toViews(rows, userId)
}

/** The meeting, if this person hosts it or is invited. Anyone else gets "not found". */
async function findFor(id: string, userId: string): Promise<Row> {
  const row = await prisma.live_workout_sessions.findFirst({ where: { id, ...isMeeting }, include: WITH_PEOPLE })
  if (!row || (row.trainerId !== userId && !dataOf(row).invited.includes(userId))) {
    throw new MeetingError('Meeting not found.', 404)
  }
  return row
}

async function findHosted(id: string, userId: string): Promise<Row> {
  const row = await findFor(id, userId)
  if (row.trainerId !== userId) throw new MeetingError('Only the host can change this meeting.', 403)
  if (dataOf(row).cancelledAt) throw new MeetingError('This meeting was cancelled.')
  if (endOf(row) < new Date()) throw new MeetingError('This meeting is over.')
  return row
}

/** Everyone the host may invite: the people named, if they accept messages from the host, and the host's team. */
async function resolveGuests(hostId: string, guestIds: string[], teamId?: string | null): Promise<string[]> {
  const guests = new Set<string>()
  if (teamId) {
    const team = await prisma.teams.findFirst({
      where: { id: teamId, trainerId: hostId, isActive: true },
      select: { team_members: { where: { status: 'ACTIVE', userId: { not: null } }, select: { userId: true } } },
    })
    if (!team) throw new MeetingError('You can only invite a team you run.', 403)
    team.team_members.forEach((m) => guests.add(m.userId!))
  }
  const named = [...new Set(guestIds)].filter((id) => id !== hostId && !guests.has(id))
  const allowed = await Promise.all(named.map((id) => canMessage(hostId, id)))
  if (allowed.includes(false)) throw new MeetingError('One of these people does not accept invitations from you.', 403)
  named.forEach((id) => guests.add(id))
  guests.delete(hostId)
  if (guests.size === 0) throw new MeetingError('Please invite at least one person.')
  if (guests.size > MAX_GUESTS) throw new MeetingError(`You can invite up to ${MAX_GUESTS} people.`)
  return [...guests]
}

export async function createMeeting(
  hostId: string,
  details: MeetingDetails,
  guests: z.infer<typeof newMeetingSchema>
): Promise<MeetingView> {
  const invitedIds = await resolveGuests(hostId, guests.guestIds, guests.teamId)
  const now = new Date()
  const row = await prisma.live_workout_sessions.create({
    data: {
      id: crypto.randomUUID(),
      trainerId: hostId,
      name: details.title,
      description: details.notes || null,
      scheduledAt: details.startsAt,
      duration: details.minutes,
      maxParticipants: invitedIds.length + 1,
      updatedAt: now,
      sessionData: asJson({
        kind: 'meeting',
        ...placeOf(details),
        timeZone: details.timeZone,
        invited: invitedIds,
        cancelledAt: null,
        revision: 0,
      }),
    },
    include: WITH_PEOPLE,
  })
  await tell(row, invitedIds, 'invited you to a meeting')
  return (await toViews([row], hostId))[0]!
}

const placeOf = (d: MeetingDetails) => ({
  online: d.online,
  link: d.online ? d.link || null : null,
  place: d.online ? null : d.place,
})

/** Changing the time asks everyone again: they said yes to another moment. */
export async function updateMeeting(id: string, hostId: string, details: MeetingDetails): Promise<MeetingView> {
  const row = await findHosted(id, hostId)
  const data = dataOf(row)
  const moved =
    row.scheduledAt.getTime() !== details.startsAt.getTime() || (row.duration ?? 60) !== details.minutes
  const updated = await prisma.live_workout_sessions.update({
    where: { id },
    data: {
      name: details.title,
      description: details.notes || null,
      scheduledAt: details.startsAt,
      duration: details.minutes,
      updatedAt: new Date(),
      sessionData: asJson({ ...data, ...placeOf(details), timeZone: details.timeZone, revision: data.revision + 1 }),
      ...(moved && { live_session_participants: { deleteMany: {} } }),
    },
    include: WITH_PEOPLE,
  })
  const stillInvited = data.invited.filter((guest) => moved || replyOf(row, guest) !== 'declined')
  await tell(updated, stillInvited, moved ? 'moved a meeting. Please answer again' : 'changed a meeting')
  return (await toViews([updated], hostId))[0]!
}

export async function cancelMeeting(id: string, hostId: string): Promise<MeetingView> {
  const row = await findHosted(id, hostId)
  const data = dataOf(row)
  const updated = await prisma.live_workout_sessions.update({
    where: { id },
    data: {
      isActive: false,
      updatedAt: new Date(),
      sessionData: asJson({ ...data, cancelledAt: new Date().toISOString(), revision: data.revision + 1 }),
    },
    include: WITH_PEOPLE,
  })
  await tell(updated, data.invited.filter((guest) => replyOf(row, guest) !== 'declined'), 'cancelled a meeting')
  return (await toViews([updated], hostId))[0]!
}

export async function replyToMeeting(id: string, userId: string, joining: boolean): Promise<MeetingView> {
  const row = await findFor(id, userId)
  if (row.trainerId === userId) throw new MeetingError('You are hosting this meeting.')
  if (dataOf(row).cancelledAt) throw new MeetingError('This meeting was cancelled.')
  if (endOf(row) < new Date()) throw new MeetingError('This meeting is over.')

  const before = replyOf(row, userId)
  const answer = { isActive: joining, leftAt: joining ? null : new Date() }
  await prisma.live_session_participants.upsert({
    where: { sessionId_userId: { sessionId: id, userId } },
    create: { id: crypto.randomUUID(), sessionId: id, userId, ...answer },
    update: { ...answer, ...(joining && { joinedAt: new Date() }) },
  })
  if (before !== (joining ? 'joined' : 'declined')) {
    const guest = await prisma.users.findUnique({ where: { id: userId }, select: { name: true } })
    await prisma.push_notifications.create({
      data: {
        id: crypto.randomUUID(),
        userId: row.trainerId,
        type: 'SESSION_INVITE',
        title: joining ? 'Someone is joining your meeting' : 'Someone cannot join your meeting',
        body: `${guest?.name || 'A guest'} ${joining ? 'will join' : 'cannot join'} "${row.name}".`,
        data: { meetingId: id, aboutUserId: userId },
      },
    })
  }
  return (await toViews([await findFor(id, userId)], userId))[0]!
}

/** A notification in the app and an email. A failed email never undoes the meeting. */
async function tell(row: Row, userIds: string[], what: string): Promise<void> {
  if (userIds.length === 0) return
  const data = dataOf(row)
  const host = row.users.name || 'Someone'
  const when = `${new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: data.timeZone,
  }).format(row.scheduledAt)} (${data.timeZone.replace(/_/g, ' ')} time)`

  await prisma.push_notifications.createMany({
    data: userIds.map((userId) => ({
      id: crypto.randomUUID(),
      userId,
      type: 'SESSION_INVITE' as const,
      title: `${host} ${what}`,
      body: `${row.name}, ${when}`,
      data: { meetingId: row.id },
    })),
  })

  const appUrl = (process.env.NEXTAUTH_URL || 'https://massimino.fitness').replace(/\/$/, '')
  const users = await prisma.users.findMany({
    where: { id: { in: userIds }, status: 'ACTIVE' },
    select: { email: true, name: true },
  })
  // One by one: the email provider limits how many can be sent at once
  for (const user of users) {
    const sent = await sendEmail({
      to: user.email,
      subject: `${host} ${what.replace('. Please answer again', '')}: ${row.name}`,
      text: [
        `Hello${user.name ? ` ${user.name}` : ''},`,
        `${host} ${what}.`,
        [
          row.name,
          when,
          `${row.duration ?? 60} minutes`,
          data.online ? 'Online. You will see the link once you say you will join.' : `Place: ${data.place}`,
        ].join('\n'),
        ...(row.description ? [row.description] : []),
        data.cancelledAt ? `Your meetings: ${appUrl}/meetings` : `Answer here: ${appUrl}/meetings`,
        'Massimino',
      ].join('\n\n'),
    }).catch((error) => ({ success: false, error: String(error) }))
    if (!sent.success) console.error('Meeting email not sent:', sent.error)
  }
}

/** The people and teams to offer when planning a meeting. `withId` adds someone whose profile led here. */
export async function inviteOptions(userId: string, withId?: string | null): Promise<InviteOptions> {
  const [links, rooms, teams] = await Promise.all([
    prisma.trainer_clients.findMany({
      where: { status: 'ACTIVE', OR: [{ trainer_profiles: { userId } }, { clientId: userId }] },
      select: { clientId: true, users: { select: PERSON }, trainer_profiles: { select: { users: { select: PERSON } } } },
    }),
    prisma.chat_room_participants.findMany({
      where: {
        userId: { not: userId },
        isActive: true,
        chat_rooms: { chat_room_participants: { some: { userId, isActive: true } }, chat_messages: { some: { deletedAt: null } } },
      },
      select: { users: { select: PERSON } },
      take: 100,
    }),
    prisma.teams.findMany({
      where: { trainerId: userId, isActive: true },
      select: {
        id: true,
        name: true,
        _count: { select: { team_members: { where: { status: 'ACTIVE', userId: { not: userId } } } } },
      },
      orderBy: { name: 'asc' },
    }),
  ])

  const people = new Map<string, InviteOptions['people'][number]>()
  const add = (p: { id: string; name: string | null; image: string | null }, relation: string) => {
    if (p.id !== userId && !people.has(p.id)) {
      people.set(p.id, { id: p.id, name: p.name ?? 'Massimino member', image: p.image, relation })
    }
  }
  links.forEach((l) => (l.clientId === userId ? add(l.trainer_profiles.users, 'Your coach') : add(l.users, 'Your athlete')))

  const others = rooms.map((r) => r.users)
  if (withId && !people.has(withId)) {
    const person = await prisma.users.findUnique({ where: { id: withId }, select: PERSON })
    if (person) others.unshift(person)
  }
  const strangers = [...new Map(others.filter((p) => !people.has(p.id)).map((p) => [p.id, p])).values()]
  const allowed = await Promise.all(strangers.map((p) => canMessage(userId, p.id)))
  strangers.forEach((p, i) => allowed[i] && add(p, 'From your messages'))

  return {
    people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name)),
    teams: teams.map((t) => ({ id: t.id, name: t.name, members: t._count.team_members })).filter((t) => t.members > 0),
  }
}

/** The meeting as a calendar file (RFC 5545). */
export async function meetingCalendarFile(id: string, userId: string): Promise<string> {
  const row = await findFor(id, userId)
  const [view] = await toViews([row], userId)
  const data = dataOf(row)
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const text = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
  const where = view!.link ?? view!.place
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Beresol BV//Massimino//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${row.id}@massimino.fitness`,
    `SEQUENCE:${data.revision}`,
    `DTSTAMP:${stamp(row.updatedAt)}`,
    `DTSTART:${stamp(row.scheduledAt)}`,
    `DTEND:${stamp(endOf(row))}`,
    `SUMMARY:${text(row.name)}`,
    ...(row.description ? [`DESCRIPTION:${text(row.description)}`] : []),
    ...(where ? [`LOCATION:${text(where)}`] : []),
    `STATUS:${data.cancelledAt ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

/** Lines longer than 75 bytes continue on the next one, after a space. */
function fold(line: string): string {
  const parts: string[] = []
  let part = ''
  let bytes = 0
  for (const char of line) {
    const size = Buffer.byteLength(char)
    if (bytes + size > 74) {
      parts.push(part)
      part = ''
      bytes = 0
    }
    part += char
    bytes += size
  }
  return [...parts, part].join('\r\n ')
}
