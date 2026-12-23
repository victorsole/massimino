/** A weekly training reminder. Days as in ISO: 1 is Monday, 7 is Sunday. */
export interface Reminder {
  days: number[];
  /** "07:30" on the clock of the person */
  time: string;
  timeZone: string;
}

export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day and clock time somewhere, as if they were UTC. */
function wallClock(at: Date, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(at)
      .map((part) => [part.type, Number(part.value)])
  );
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!);
}

/** The moment a clock somewhere shows this time. An hour that summer time skips becomes the next one. */
function momentOf(wall: number, timeZone: string): Date {
  let guess = wall;
  for (let i = 0; i < 2; i++) guess += wall - wallClock(new Date(guess), timeZone);
  return new Date(guess);
}

/** "2026-12-23" where the person is. */
export const dayIn = (at: Date, timeZone: string) => new Date(wallClock(at, timeZone)).toISOString().slice(0, 10);

/** The next reminder after a moment, or null without days. */
export function nextReminder({ days, time, timeZone }: Reminder, after: Date): Date | null {
  const [hour, minute] = time.split(':').map(Number);
  const today = new Date(wallClock(after, timeZone));
  for (let ahead = 0; ahead <= 7; ahead++) {
    const wall = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + ahead, hour, minute);
    if (!days.includes(new Date(wall).getUTCDay() || 7)) continue;
    const moment = momentOf(wall, timeZone);
    if (moment > after) return moment;
  }
  return null;
}
