export type MeetingReply = 'joined' | 'declined' | 'pending'

export interface MeetingPerson {
  id: string
  name: string
  image: string | null
}

/** A meeting as one person may see it. */
export interface MeetingView {
  id: string
  title: string
  notes: string | null
  startsAt: string
  minutes: number
  online: boolean
  /** Only for the host and for people who said they will join */
  link: string | null
  place: string | null
  cancelled: boolean
  isHost: boolean
  host: MeetingPerson
  /** null for the host */
  myReply: MeetingReply | null
  invitedCount: number
  joinedCount: number
  /** Who was invited and what they answered: only the host sees it */
  guests: (MeetingPerson & { reply: MeetingReply })[] | null
}

export interface InviteOptions {
  people: (MeetingPerson & { relation: string })[]
  teams: { id: string; name: string; members: number }[]
}
