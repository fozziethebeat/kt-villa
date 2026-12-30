import { defineConfig } from '@playwright/test';

export default defineConfig({
  workers: 3,
  fullyParallel: true,
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:5174',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'npm run dev', port: 5174, reuseExistingServer: true },
});
