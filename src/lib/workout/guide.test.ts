import { describe, expect, it } from 'vitest';
import { coverOf, sortMedia, toSteps } from './guide';

describe('the guide of an exercise', () => {
  it('takes the numbers off the steps, however they are written', () => {
    expect(toSteps('Step:1 Sit down.\nStep:2 Stand up.')).toEqual(['Sit down.', 'Stand up.']);
    expect(toSteps('Step 1: Sit down.\r\n\r\n2. Stand up.\n3) Rest.')).toEqual(['Sit down.', 'Stand up.', 'Rest.']);
  });
  it('leaves words and amounts alone', () => {
    expect(toSteps('Step up onto the box.\n1.5 metres apart.\n90 degrees at the knee.')).toEqual(['Step up onto the box.', '1.5 metres apart.', '90 degrees at the knee.']);
    expect(toSteps(null)).toEqual([]);
  });
  it('puts moving pictures first and films apart', () => {
    const of = (url: string, title: string | null = null) => ({ id: url, url, title });
    const sorted = sortMedia([of('/a/10.jpg'), of('/a/2.jpg'), of('https://x.test/m.gif'), of('/a/2.jpg'), of('/up/film.mp4'), of('https://www.youtube.com/watch?v=1'), of('https://youtu.be/2', 'Squat')]);
    expect(sorted.pictures).toEqual(['https://x.test/m.gif', '/a/2.jpg', '/a/10.jpg']);
    expect(sorted.films).toEqual(['/up/film.mp4']);
    expect(sorted.links.map((l) => l.title)).toEqual(['youtube.com', 'Squat']);
  });
});

describe('coverOf', () => {
  it('takes a picture of our own first, then a moving one', () => {
    expect(coverOf(['https://static.exercisedb.dev/media/a.gif', '/exercises/a.jpg'])).toBe('/exercises/a.jpg');
    expect(coverOf(['https://example.org/0.jpg', 'https://static.exercisedb.dev/media/a.gif', null])).toBe('https://static.exercisedb.dev/media/a.gif');
  });
  it('never takes a film or its page', () => {
    expect(coverOf(['https://www.youtube.com/watch?v=1', '/exercises/a.mp4', null])).toBeNull();
    expect(coverOf([])).toBeNull();
  });
});
