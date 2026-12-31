import { defineConfig, devices } from '@playwright/test';

// Runs against a production build so that code splitting and SPA fallback are exercised.
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:4190', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4190 --strictPort',
    url: 'http://localhost:4190',
    reuseExistingServer: false,
  },
});
