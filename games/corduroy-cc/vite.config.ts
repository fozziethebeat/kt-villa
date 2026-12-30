import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: { port: 5174, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 }, // Phaser alone is ~1.3 MB
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
});
