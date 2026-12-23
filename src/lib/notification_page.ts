/** What a notification carries besides its text. */
export interface NoticeData {
  page?: string;
  roomId?: string;
  meetingId?: string;
  aboutUserId?: string;
}

/** The page a notification is about, if there is one. The bell and the phone open the same one. */
export function pageOf(type: string, data: NoticeData | null | undefined): string | null {
  if (type === 'SESSION_INVITE' && data?.meetingId) return '/meetings';
  if (type === 'MESSAGE' && !data?.page) return data?.roomId ? `/messages?room=${data.roomId}` : '/messages';
  if (data?.page && /^\/(?![/\\])/.test(data.page)) return data.page;
  return null;
}
