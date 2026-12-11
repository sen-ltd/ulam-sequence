import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/portfolio/ulam-sequence/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    testTimeout: 120000,
  },
});
