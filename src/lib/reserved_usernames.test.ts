import { readdirSync } from 'fs';
import { expect, it } from 'vitest';
import { RESERVED_USERNAMES } from './reserved_usernames';

it('reserves every page of the site', () => {
  const pages = readdirSync('src/app', { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]/.test(d.name)).map((d) => d.name);
  expect(pages.filter((name) => !RESERVED_USERNAMES.has(name))).toEqual([]);
});
