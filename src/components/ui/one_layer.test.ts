import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Dialogs, confirmation boxes, menus and lists tell each other apart through these packages.
// With two copies, a click in a confirmation box counts as a click outside the dialog under it.
describe('one copy of what dialogs share', () => {
  const installed = Object.keys(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages);
  it.each(['react-dismissable-layer', 'react-focus-scope'])('%s', (name) => {
    expect(installed.filter((path) => path.endsWith(`node_modules/@radix-ui/${name}`))).toHaveLength(1);
  });
});
