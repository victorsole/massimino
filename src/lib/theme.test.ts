import { describe, expect, it } from 'vitest';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { pairs } = require('../../tailwind.dark');

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('dark mode', () => {
  const { bg, text } = pairs;
  const grounds = ['white', 'gray-50', 'gray-100', 'brand-secondary', 'brand-secondary-dark'];
  it('text reads on every ground (4.5:1)', () => {
    const inks = Object.keys(text).filter((k) => /^(gray-[5-9]|blue-[6-9]|brand|black)|-(600|700|800|900)$/.test(k));
    const weak = inks.flatMap((i) => grounds.filter((g) => contrast(text[i][1], bg[g][1]) < 4.5).map((g) => `${i} on ${g}`));
    expect(weak).toEqual([]);
  });
  it('coloured text reads on its own tint', () => {
    const weak = Object.keys(bg)
      .filter((k) => /-(50|100)$/.test(k) && !k.startsWith('gray'))
      .flatMap((k) => ['700', '800'].map((n) => [k, k.replace(/\d+$/, n)] as const))
      .filter(([g, i]) => text[i] && contrast(text[i][1], bg[g][1]) < 4.5)
      .map(([g, i]) => `${i} on ${g}`);
    expect(weak).toEqual([]);
  });
  it('white reads on the buttons', () => {
    for (const k of ['brand-primary', 'brand-primary-dark']) expect(contrast('#FFFDF8', bg[k][1])).toBeGreaterThan(4.5);
  });
});
