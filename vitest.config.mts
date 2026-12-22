import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Unit tests for the parts that only calculate. They need no database and no keys.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
});
