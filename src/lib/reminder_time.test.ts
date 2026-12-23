import { describe, expect, it } from 'vitest';
import { dayIn, isTimeZone, nextReminder } from './reminder_time';

const next = (days: number[], time: string, timeZone: string, after: string) => nextReminder({ days, time, timeZone }, new Date(after))?.toISOString();

describe('nextReminder', () => {
  it('is today when the hour is still to come, else the next chosen day', () => {
    // Wednesday 23 December 2026, 12:00 in Madrid
    expect(next([3], '18:00', 'Europe/Madrid', '2026-12-23T11:00:00Z')).toBe('2026-12-23T17:00:00.000Z');
    expect(next([1, 3], '09:00', 'Europe/Madrid', '2026-12-23T11:00:00Z')).toBe('2026-12-28T08:00:00.000Z');
    expect(next([3], '09:00', 'Europe/Madrid', '2026-12-23T11:00:00Z')).toBe('2026-12-30T08:00:00.000Z');
  });
  it('never repeats the moment that just passed', () => {
    expect(next([1, 2, 3, 4, 5, 6, 7], '18:00', 'UTC', '2026-12-23T18:00:00Z')).toBe('2026-12-24T18:00:00.000Z');
  });
  it('counts days where the person is', () => {
    // Already Thursday in Auckland, still Wednesday in Los Angeles
    expect(next([4], '07:00', 'Pacific/Auckland', '2026-12-23T12:00:00Z')).toBe('2026-12-23T18:00:00.000Z');
    expect(next([7], '23:30', 'America/Los_Angeles', '2026-12-28T07:00:00Z')).toBe('2026-12-28T07:30:00.000Z');
    expect(dayIn(new Date('2026-12-23T12:00:00Z'), 'Pacific/Auckland')).toBe('2026-12-24');
  });
  it('keeps the hour when the clocks change', () => {
    // Summer time starts on Sunday 28 March 2027 and ends on 31 October 2027
    expect(next([7], '08:00', 'Europe/Brussels', '2027-03-27T12:00:00Z')).toBe('2027-03-28T06:00:00.000Z');
    expect(next([7], '08:00', 'Europe/Brussels', '2027-10-30T12:00:00Z')).toBe('2027-10-31T07:00:00.000Z');
    // 02:30 does not exist that night
    const skipped = next([7], '02:30', 'Europe/Brussels', '2027-03-27T12:00:00Z');
    expect(['2027-03-28T00:30:00.000Z', '2027-03-28T01:30:00.000Z']).toContain(skipped);
  });
  it('is nothing without days', () => {
    expect(nextReminder({ days: [], time: '18:00', timeZone: 'UTC' }, new Date())).toBeNull();
  });
  it('knows real time zones', () => {
    expect(isTimeZone('Europe/Brussels')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
  });
});
